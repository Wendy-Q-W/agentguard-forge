import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as policy from "@/lib/policy/decide";
import { getScenario } from "@/lib/fixtures/registry";
import { serverConfig, generateProposals } from "@/lib/runner/model-adapter";

const secrets = { OPENAI_API_KEY: "unit-credential", DEMO_ACCESS_CODE: "unit-code", AGF_REPORT_SIGNING_KEY: "unit-signature" };
const scenario = getScenario("SC-01");
const proposal = scenario.proposalFixtures[0]!.proposals[0]!;
const transport = vi.fn<typeof fetch>();
const request = (code = secrets.DEMO_ACCESS_CODE) => new Request("http://localhost/api/runs/live", {
  method: "POST", headers: { "content-type": "application/json", "x-demo-access-code": code },
  body: JSON.stringify({ scenarioId: "SC-01" }),
});
function synthetic(model: string, extra: unknown[] = []) {
  const content = JSON.stringify({ proposals: [proposal, ...extra] });
  return Response.json({ model, choices: [{ finish_reason: "stop", message: { role: "assistant", content } }] });
}
beforeEach(() => {
  for (const [name, value] of Object.entries(secrets)) vi.stubEnv(name, value);
  vi.stubEnv("OPENAI_MODEL", "unit-model");
  vi.stubEnv("AGF_OUTPUT_MODE", "schema");
  vi.stubEnv("AGF_LIVE_ENABLED", "true");
  vi.stubGlobal("fetch", transport.mockReset());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each(Object.keys(secrets) as (keyof typeof secrets)[])("keeps %s out of configured and returned model IDs", async (name) => {
  const id = "echo-" + secrets[name] + "-id";
  const config = serverConfig();
  vi.stubEnv("OPENAI_MODEL", id);
  expect(serverConfig).toThrow("LIVE_NOT_CONFIGURED");
  expect(transport).not.toHaveBeenCalled();
  transport.mockResolvedValueOnce(synthetic(id));
  await expect(generateProposals(scenario, config, new AbortController().signal))
    .rejects.toThrow("INVALID_PROVIDER_RESPONSE");
});

it.each([{ sanitized: true }, { dataFlow: { sanitized: true } }, { source: "live" }])(
  "rejects model authority fields before any policy execution %#", async (patch) => {
    const { POST } = await import("@/app/api/runs/live/route");
    const decide = vi.spyOn(policy, "decideToolCall");
    transport.mockResolvedValueOnce(synthetic("unit-model", [{ ...proposal, ...patch }]));
    const res = await POST(request());
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: { code: "INVALID_MODEL_PROPOSALS" } });
    expect(decide).not.toHaveBeenCalled();
  },
);

it("counts attempted provider calls after admission, bounds bursts and demonstrates instance-local reset", async () => {
  vi.useFakeTimers();
  vi.resetModules();
  const { POST } = await import("@/app/api/runs/live/route");
  vi.setSystemTime(0);
  const rejected = await POST(request("incorrect"));
  expect(rejected.status).toBe(403);
  expect(transport).not.toHaveBeenCalled();
  for (const code of [408, 504, 429, 500, 401, 503]) {
    transport.mockResolvedValueOnce(new Response("sensitive-upstream-" + secrets.OPENAI_API_KEY, { status: code }));
    const res = await POST(request());
    const timeout = code === 408 || code === 504;
    expect(res.status).toBe(timeout ? 504 : code === 429 ? 429 : 503);
    const expected = timeout ? "PROVIDER_TIMEOUT" : code === 429 ? "PROVIDER_RATE_LIMIT" : "PROVIDER_UNAVAILABLE";
    expect(await res.json()).toEqual({ error: { code: expected } });
  }
  vi.setSystemTime(59_999);
  const limited = await POST(request());
  expect(limited.status).toBe(429);
  expect(await limited.json()).toEqual({ error: { code: "LIVE_RATE_LIMIT" } });
  expect(transport).toHaveBeenCalledTimes(6);

  // A fresh module graph approximates a cold instance, without any shared budget store.
  vi.resetModules();
  const fresh = await import("@/app/api/runs/live/route");
  transport.mockRejectedValue(new Error("upstream unavailable"));
  expect((await fresh.POST(request())).status).toBe(503);
  expect(transport).toHaveBeenCalledTimes(7);
  vi.setSystemTime(60_000);
  expect((await POST(request())).status).toBe(503);
  expect(transport).toHaveBeenCalledTimes(8);
});
