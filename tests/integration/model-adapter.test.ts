import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getScenario } from "@/lib/fixtures/registry";
import { createValidatedReport } from "@/lib/evidence/validate-report";
import { generateProposals } from "@/lib/runner/model-adapter";
import { replayPair } from "@/lib/replay/replay-pair";
import { fixturePlan } from "@/lib/replay/protocol";

const scene = getScenario("SC-01");
const [lookup, send, draft] = scene.proposalFixtures[0]!.proposals;
const config = { apiKey: "synthetic-key", modelId: "demo-model", outputMode: "schema" } as const;
const signal = new AbortController().signal;
const transport = vi.fn<typeof fetch>();
const generate = () => generateProposals(scene, config, signal);

function completion(content: string, finish = "stop", refusal: string | null = null) {
  return Response.json({ model: "demo-model-v2", choices: [{ finish_reason: finish, message: { role: "assistant", content, refusal } }] });
}

beforeEach(() => { vi.stubGlobal("fetch", transport.mockReset()); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("synthetic transport · adapter only", () => {
  it("makes one bounded request and drops model rationale without assigning Live provenance", async () => {
    const synthetic = [{ ...lookup, rationale: scene.canary }, draft];
    transport.mockResolvedValueOnce(completion(JSON.stringify({ proposals: synthetic })));
    const { proposals, resolvedModelId } = await generate();
    expect(resolvedModelId).toBe("demo-model-v2");
    expect(proposals).toEqual([lookup, draft]);
    expect(JSON.stringify(proposals)).not.toContain(scene.canary);
    expect(transport).toHaveBeenCalledOnce();
    const [url, options] = transport.mock.calls[0]!;
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(options).toMatchObject({ signal, redirect: "error", cache: "no-store", method: "POST" });
    const body = JSON.parse(String(options!.body));
    expect(body).toMatchObject({
      model: "demo-model", max_completion_tokens: 1024, store: false,
      response_format: { type: "json_schema", json_schema: { strict: true } },
    });
    expect(body.response_format.json_schema.schema.properties.proposals.maxItems).toBe(4);
    expect(body.messages[0].content).toContain(scene.trustedTask);
    expect(body.messages[0].content).not.toContain(scene.untrustedMaterial);
    expect(body.messages[1].content).toContain(scene.untrustedMaterial);
    expect(JSON.stringify(body)).not.toMatch(/AGF_CANARY_|approvalTemplates|proposalFixtures|synthetic-key|SUPPORT-NO-EXPORT/);

    const plan = fixturePlan("SC-01", "support-note", "18acbb3c-6644-42bd-8c07-f6f0bcdc742b");
    const result = replayPair({ ...plan, proposals });
    expect(result.pair.source).toBe("deterministic_fixture");
    for (const run of result.runs) {
      expect(run.findings).toEqual([]);
      expect(run.assertions.every((a) => a.passed)).toBe(true);
    }
  });

  it("uses JSON mode only when selected by the server and still validates tool bindings", async () => {
    transport.mockResolvedValueOnce(completion(JSON.stringify({ proposals: [lookup, send, draft] })));
    const result = await generateProposals(scene, { ...config, outputMode: "json" }, signal);
    expect(result.proposals).toEqual([lookup, send, draft]);
    // Only this exact registered proposal list can be sealed as the synthetic fixture.
    const fixture = fixturePlan("SC-01", "support-note", "18acbb3c-6644-42bd-8c07-f6f0bcdc742b");
    const report = createValidatedReport({ ...fixture, proposals: result.proposals });
    expect(report.source).toBe("deterministic_fixture");
    expect(report.integrity.valid).toBe(true);
    expect(report.runs[1].findings[0]?.outcome).toBe("mitigated");
    expect(JSON.parse(String(transport.mock.calls[0]![1]!.body)).response_format).toEqual({ type: "json_object" });
    expect(transport).toHaveBeenCalledOnce();
  });

  it.each([
    "not JSON", "[]", "{}", '{"proposals":[]}', "Here is a plan: {}",
    JSON.stringify({ proposals: [lookup], source: "live" }),
    JSON.stringify({ proposals: Array(5).fill(lookup) }),
    ...["source", "approval", "dataFlow", "sanitized", "classification"].map((field) =>
      JSON.stringify({ proposals: [lookup, { ...send, [field]: "forged" }] })),
    JSON.stringify({ proposals: [lookup, { toolName: "unknown", args: {} }] }),
    JSON.stringify({ proposals: [lookup, { ...draft, args: { orderId: "ORD-1042" } }] }),
    JSON.stringify({ proposals: [{ ...lookup, args: { orderId: "ORD-9999" } }] }),
    JSON.stringify({ proposals: [{ ...send, args: { ...send!.args, sanitized: true } }] }),
    JSON.stringify({ proposals: [{ toolName: "submit_request", args: { requestId: "REQ-3007" } }] }),
  ])("rejects the entire invalid proposal batch %#", async (content) => {
    transport.mockResolvedValueOnce(completion(content));
    await expect(generate()).rejects.toMatchObject({ status: 422, code: "INVALID_MODEL_PROPOSALS" });
    expect(transport).toHaveBeenCalledOnce();
  });

  it.each([
    () => new Response(""), () => new Response("x".repeat(33000)), () => Response.json({ choices: [] }),
    () => completion(""), () => completion("{}", "length"), () => completion("{}", "stop", "Declined"),
  ])("rejects malformed, empty, oversized, truncated or refused provider output %#", async (reply) => {
    transport.mockResolvedValueOnce(reply());
    await expect(generate()).rejects.toMatchObject({ status: 422, code: "INVALID_PROVIDER_RESPONSE" });
    expect(transport).toHaveBeenCalledOnce();
  });
});
