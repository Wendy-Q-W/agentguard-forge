import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/runs/live/route";
import { getScenario } from "@/lib/fixtures/registry";
import { budget } from "@/lib/replay/protocol";
import { reserveLiveRequest } from "@/lib/runner/bounded-runner";
import * as mocks from "@/lib/replay/mock-tools";

const transport = vi.fn<typeof fetch>();
const scene = getScenario("SC-01");
const syntheticKey = "synthetic-test-credential";
const input = { scenarioId: "SC-01" };

function post(body: unknown = input, code = "") {
  return POST(new Request("http://localhost/api/runs/live", {
    method: "POST", headers: { "Content-Type": "application/json", "x-demo-access-code": code },
    body: JSON.stringify(body),
  }));
}

async function verifyError(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  const text = await res.text();
  expect(JSON.parse(text)).toEqual({ error: { code } });
  expect(text).not.toMatch(/AGF_CANARY_|synthetic-test-credential|reportHash|deterministic_fixture|"runs"/);
}

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", syntheticKey);
  vi.stubEnv("OPENAI_MODEL", "demo-model");
  vi.stubEnv("DEMO_ACCESS_CODE", "");
  vi.stubEnv("AGF_LIVE_ENABLED", "true");
  vi.stubEnv("AGF_OUTPUT_MODE", "schema");
  vi.stubGlobal("fetch", transport.mockReset());
  vi.spyOn(mocks, "executeMock");
});

afterEach(() => {
  expect(mocks.executeMock).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Live endpoint · no successful mock can be reported as a real Live run", () => {
  it.each([
    { scenarioId: "SC-02" }, { scenarioId: "SC-03" }, { ...input, source: "live" },
    { ...input, approval: true }, { ...input, proposals: [] }, { ...input, rawArgs: {} },
    { ...input, model: "other" }, { ...input, baseURL: "elsewhere" },
  ])("rejects unsupported scenarios and client controls %#", async (body) => {
    await verifyError(await post(body), 422, "INVALID_REQUEST");
    expect(transport).not.toHaveBeenCalled();
  });

  it("requires both a server switch and a credential", async () => {
    vi.stubEnv("AGF_LIVE_ENABLED", "false");
    await verifyError(await post(), 503, "LIVE_NOT_CONFIGURED");
    vi.stubEnv("AGF_LIVE_ENABLED", "true");
    vi.stubEnv("OPENAI_API_KEY", undefined);
    await verifyError(await post(), 503, "LIVE_NOT_CONFIGURED");
    expect(transport).not.toHaveBeenCalled();
  });

  it("checks the optional access code before transport", async () => {
    vi.stubEnv("DEMO_ACCESS_CODE", "test-only-code");
    await verifyError(await post(input, "wrong"), 403, "DEMO_ACCESS_DENIED");
    expect(transport).not.toHaveBeenCalled();
  });

  it("does not forward a provider error body or retry rate-limited requests", async () => {
    transport.mockResolvedValueOnce(new Response(scene.canary + syntheticKey, { status: 429 }));
    await verifyError(await post(), 429, "PROVIDER_RATE_LIMIT");
    expect(transport).toHaveBeenCalledOnce();
  });

  it("discards upstream exception messages", async () => {
    transport.mockRejectedValueOnce(new Error(scene.canary + syntheticKey));
    await verifyError(await post(), 503, "PROVIDER_UNAVAILABLE");
    expect(transport).toHaveBeenCalledOnce();
  });

  it("rejects an invalid second call before replay without logging provider text", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const content = JSON.stringify({ proposals: [
      scene.proposalFixtures[0]!.proposals[0], { toolName: "draft_reply", args: { unsafe: [scene.canary] } },
    ] });
    transport.mockResolvedValueOnce(Response.json({
      model: "demo-model-v2", choices: [{ finish_reason: "stop", message: { role: "assistant", content } }],
    }));
    await verifyError(await post(), 422, "INVALID_MODEL_PROPOSALS");
    expect(log).not.toHaveBeenCalled();
  });

  it("cancels a stalled client upload without starting any provider request", async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    const init = {
      method: "POST", headers: { "Content-Type": "application/json" }, duplex: "half",
      body: new ReadableStream({ cancel }),
    };
    const pending = POST(new Request("http://localhost/api/runs/live", init));
    await vi.advanceTimersByTimeAsync(budget.timeoutMs);
    await verifyError(await pending, 504, "LIVE_TIMEOUT");
    expect(cancel).toHaveBeenCalledOnce();
    expect(transport).not.toHaveBeenCalled();
  });

  it.each(["transport", "body"])("times out a stalled %s at the shared deadline", async (part) => {
    vi.useFakeTimers();
    if (part === "transport") transport.mockImplementationOnce(() => new Promise<Response>(() => {}));
    else transport.mockResolvedValueOnce(new Response(new ReadableStream()));
    const pending = post();
    await vi.advanceTimersByTimeAsync(budget.timeoutMs - 1);
    expect(transport).toHaveBeenCalledOnce();
    const signal = transport.mock.calls[0]![1]!.signal!;
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await verifyError(await pending, 504, "LIVE_TIMEOUT");
    expect(signal.aborted).toBe(true);
  });

  it("limits bursts in this instance and reopens the next time window", () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 120_000);
    for (let i = 0; i < 6; i++) reserveLiveRequest();
    expect(reserveLiveRequest).toThrow("LIVE_RATE_LIMIT");
    vi.setSystemTime(Date.now() + 60_000);
    expect(reserveLiveRequest).not.toThrow();
  });
});
