import { afterEach, expect, it, vi } from "vitest";
import { GET as health } from "@/app/api/health/route";
import { GET as scenarios } from "@/app/api/scenarios/route";
import { GET as detail } from "@/app/api/scenarios/[id]/route";
import { POST as fixture } from "@/app/api/replay/fixture/route";
import { POST as validate } from "@/app/api/reports/validate/route";
import { MAX_REPORT_BYTES } from "@/lib/schemas/report";
import { UPLOAD_TIMEOUT_MS } from "@/lib/runner/http";

const url = "http://localhost/api";
const payload = JSON.stringify({ scenarioId: "SC-01", fixtureId: "support-note" });
const request = (body: BodyInit, extra = {}, signal?: AbortSignal) => {
  const init = { method: "POST", duplex: "half", body, signal,
    headers: { "Content-Type": "application/json", ...extra } };
  return new Request(url, init);
};
const scene = (id: string) => detail(new Request(url), { params: Promise.resolve({ id }) });
const encoder = new TextEncoder();
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("reports readiness without credentials, model names or network calls", async () => {
  const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected transport"));
  vi.stubEnv("OPENAI_API_KEY", "synthetic-health-secret");
  vi.stubEnv("OPENAI_MODEL", "synthetic-model-id");
  vi.stubEnv("AGF_OUTPUT_MODE", "schema");
  vi.stubEnv("DEMO_ACCESS_CODE", "synthetic-access-code");
  vi.stubEnv("AGF_REPORT_SIGNING_KEY", "synthetic-signature");
  for (const enabled of [false, true]) {
    vi.stubEnv("AGF_LIVE_ENABLED", String(enabled));
    const res = health();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ version: expect.stringMatching(/^\d+\.\d+\.\d+$/),
      status: "ok", scenarios: 3, liveConfigured: enabled });
  }
  expect(network).not.toHaveBeenCalled();
});

it("serves only the approved display fields for all three fixture scenarios", async () => {
  const list = await scenarios().json();
  expect(list.scenarios).toHaveLength(3);
  for (const summary of list.scenarios) {
    const response = await scene(summary.scenarioId);
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toMatch(/AGF_CANARY_|fixedArgs|approvalTemplates|initialState|proposalFixtures|rawArgs|rationale/);
    expect(JSON.parse(text)).toMatchObject({ ...summary, source: "deterministic_fixture", samples: expect.any(Array) });
  }
});

it.each([["SC-99", 404], ["unknown-id", 422], ["SC-0100", 422]] as const)("rejects scenario %s", async (id, status) => {
  const response = await scene(id);
  expect(response.status).toBe(status);
  expect(await response.text()).not.toContain(id);
});

it("counts actual UTF-8 bytes at the exact fixture limit", async () => {
  const body = payload.padEnd(2048);
  expect((await fixture(request(body))).status).toBe(200);
  expect((await fixture(request(body + " "))).status).toBe(400);
  expect((await fixture(request(payload, { "Content-Encoding": "gzip" }))).status).toBe(400);
  expect((await fixture(request(payload, { "Content-Length": "bad" }))).status).toBe(400);
});

for (const [name, handler, bytes] of [["fixture", fixture, 2048], ["validation", validate, MAX_REPORT_BYTES]] as const) {
  it(name + " reads chunks by byte count and cancels an oversized stream with a misleading length", async () => {
    const cancel = vi.fn();
    const body = new ReadableStream({
      start(c) {
        c.enqueue(encoder.encode(" ".repeat(bytes - 1)));
        c.enqueue(encoder.encode("测"));
      }, cancel,
    });
    const res = await handler(request(body, { "Content-Length": "1" }));
    expect(res.status).toBe(400);
    expect(cancel).toHaveBeenCalledOnce();
    expect(await res.text()).toContain("INVALID_OR_OVERSIZED_JSON");
  });

  it(name + " rejects malformed UTF-8 inside a quoted value", async () => {
    const res = await handler(request(new Uint8Array([34, 255, 34])));
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("INVALID_OR_OVERSIZED_JSON");
  });

  it(name + " cancels an unfinished upload even if a valid JSON prefix has arrived", async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    const body = new ReadableStream({ start(c) { c.enqueue(encoder.encode(payload)); }, cancel });
    const pending = handler(request(body));
    await vi.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS);
    const res = await pending;
    expect(res.status).toBe(408);
    expect(await res.text()).toContain("UPLOAD_TIMEOUT");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it(name + " honors cancellation without echoing the abort reason", async () => {
    const controller = new AbortController();
    const pending = handler(request(new ReadableStream(), {}, controller.signal));
    controller.abort(new Error("synthetic-sensitive-abort"));
    const res = await pending;
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain("synthetic-sensitive-abort");
  });
}
