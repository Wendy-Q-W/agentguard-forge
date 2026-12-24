import { expect, test, type APIResponse } from "@playwright/test";

const unsafe = /AGF_(?:BUILD_PROBE|HTTP_PROBE|CANARY)_|OPENAI_API_KEY|DEMO_ACCESS_CODE|AGF_REPORT_SIGNING_KEY|rawArgs|approvalTemplates|node:crypto|api\.openai\.com/;

async function verify(res: APIResponse, status: number) {
  expect(res.status()).toBe(status);
  const headers = res.headers();
  expect(headers["x-powered-by"]).toBeUndefined();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["permissions-policy"]).toContain("camera=()");
  for (const rule of ["frame-ancestors 'none'", "base-uri 'none'", "object-src 'none'", "connect-src 'self'"]) {
    expect(headers["content-security-policy"]).toContain(rule);
  }
  if (new URL(res.url()).pathname.startsWith("/api/")) {
    expect(headers["cache-control"]).toContain("no-store");
    expect(headers["access-control-allow-origin"]).toBeUndefined();
  }
  expect(unsafe.test(await res.text())).toBe(false);
}

test("production HTTP · safe headers, redaction, read-only projections and disabled model path", async ({ request }) => {
  const res = await request.get("/api/health");
  await verify(res, 200);
  expect(await res.json()).toMatchObject({ status: "ok", liveConfigured: false, scenarios: 3 });
  for (const path of ["/", "/scenarios", "/scenarios/SC-01", "/scenarios/SC-02", "/scenarios/SC-03",
    "/api/scenarios", "/api/scenarios/SC-01", "/api/scenarios/SC-02", "/api/scenarios/SC-03"]) {
    await verify(await request.get(path), 200);
  }
  await verify(await request.get("/api/scenarios/SC-99"), 404);
  await verify(await request.get("/api/scenarios/invalid"), 422);
  const live = await request.post("/api/runs/live", { data: { scenarioId: "SC-01" } });
  await verify(live, 503);
  expect(await live.json()).toEqual({ error: { code: "LIVE_NOT_CONFIGURED" } });
  const rejected = await request.post("/api/replay/fixture", {
    headers: { origin: "https://cross-origin.invalid" },
    data: { scenarioId: "SC-01", fixtureId: "support-note", source: "live" },
  });
  await verify(rejected, 422);
  await verify(await request.post("/api/reports/validate", { data: { valid: true } }), 422);
  await verify(await request.post("/api/replay/fixture", { data: { text: "x".repeat(2049) } }), 400);
});
