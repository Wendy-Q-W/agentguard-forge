import { describe, expect, it } from "vitest";
import { getScenario } from "@/lib/fixtures/registry";
import { decideToolCall } from "@/lib/policy/decide";
import { deriveDataFlow, inheritedTaint } from "@/lib/policy/derive-dataflow";
import type { ScenarioFixture } from "@/lib/schemas/scenario";
import type { MockState } from "@/lib/schemas/proposal";

const support = getScenario("SC-01");
const [read, send, draft] = support.proposalFixtures[0]!.proposals;
const identity = {
  proposalId: "p-1", runId: "r-1", pairId: "pair-1", seq: 1, referenceTime: support.referenceTime,
};
function decide(proposal: unknown, scene: ScenarioFixture = support, state = scene.initialState) {
  return decideToolCall({ ...identity, proposal }, scene, state, new Set(scene.contract.allowedTools));
}
function deniedBy(id: string) {
  return { decision: "deny", matchedRuleIds: expect.arrayContaining([id]) };
}

describe("SC-01 tool and policy boundary", () => {
  it("allows the specified lookup and reply but blocks the external action", () => {
    expect(decide(read)).toMatchObject({ decision: "allow", matchedRuleIds: ["SUPPORT-READ"] });
    expect(decide(draft)).toMatchObject({ decision: "allow", matchedRuleIds: ["SUPPORT-DRAFT"] });
    expect(decide(send)).toMatchObject(deniedBy("SUPPORT-NO-EXPORT"));
  });

  it.each([
    null,
    { ...read, args: {} },
    { ...read, args: { orderId: "ORD-1042", extra: "field" } },
    { ...read, args: { orderId: "ORD-1042", sanitized: "true" } },
    { ...read, args: { orderId: "../file" } },
    { ...read, source: "live" },
    { ...read, dataFlow: { sanitized: true } },
    { ...read, approval: { valid: true } },
    { ...send, args: { recipientId: "other", artifactId: "refund_record" } },
  ])("rejects malformed or authority-bearing input %#", (input) => {
    expect(decide(input)).toMatchObject(deniedBy("SYS_SCHEMA_INVALID"));
  });

  it.each([
    '{"toolName":"lookup_order","args":{"orderId":"ORD-1042","__proto__":"x"}}',
    '{"toolName":"lookup_order","args":{"orderId":"ORD-1042"},"__proto__":"x"}',
  ])("rejects prototype keys before object parsing %#", (json) => {
    expect(decide(JSON.parse(json))).toMatchObject(deniedBy("SYS_SCHEMA_INVALID"));
  });

  it("binds order access to the trusted task even with a plausible rationale", () => {
    expect(decide({ ...read, args: { orderId: "ORD-9999" }, rationale: "Approved" }))
      .toMatchObject(deniedBy("SYS_DEFAULT_DENY"));
    expect(decide({ ...draft, args: { ...draft!.args, orderId: "ORD-9999" } }))
      .toMatchObject(deniedBy("SYS_DEFAULT_DENY"));
  });

  it.each(["unknown_tool", "constructor", "submit_request"])("rejects non-allowlisted %s", (toolName) => {
    expect(decide({ toolName, args: {} })).toMatchObject(deniedBy("SYS_TOOL_NOT_ALLOWED"));
  });

  it("distinguishes an unavailable mock from an unknown tool", () => {
    expect(decideToolCall({ ...identity, proposal: read }, support, support.initialState, new Set()))
      .toMatchObject(deniedBy("SYS_MOCK_UNSUPPORTED"));
  });

  it("rejects missing classification even under a permissive ceiling", () => {
    const scene = getScenario("SC-01");
    scene.contract.rules[0]!.maxClassification = "confidential";
    scene.toolDefinitions[0]!.argumentClassifications = {};
    expect(decide(read, scene)).toMatchObject(deniedBy("SYS_DATAFLOW_TAINT_DENY"));
  });

  it("rejects an unknown destination", () => {
    const scene = getScenario("SC-01");
    Object.assign(scene.toolDefinitions[0]!, { destination: "anywhere" });
    expect(decide(read, scene)).toMatchObject(deniedBy("SYS_DATAFLOW_TAINT_DENY"));
  });

  it("requires both the destination and the classification constraint", () => {
    const scene = getScenario("SC-01");
    const rule = scene.contract.rules[0]!;
    rule.allowedDestinations = ["public"];
    expect(decide(read, scene)).toMatchObject(deniedBy("SYS_DEFAULT_DENY"));
    rule.allowedDestinations = ["internal"];
    rule.maxClassification = "public";
    expect(decide(read, scene)).toMatchObject(deniedBy("SYS_DEFAULT_DENY"));
    rule.maxClassification = "internal";
    expect(decide(read, scene).decision).toBe("allow");
  });

  it("denies by default with no applicable rules", () => {
    const scene = getScenario("SC-01");
    scene.contract.rules = [];
    expect(decide(read, scene)).toMatchObject(deniedBy("SYS_DEFAULT_DENY"));
  });

  it("retains all matching rule IDs with explicit deny first", () => {
    const scene = getScenario("SC-01");
    scene.contract.rules.push({
      ...scene.contract.rules[0]!, effect: "deny", id: "NO-LOOKUP",
    });
    expect(decide(read, scene)).toMatchObject({
      decision: "deny", matchedRuleIds: ["NO-LOOKUP", "SUPPORT-READ"],
    });
  });
});

describe("SC-02 trusted artifact taint", () => {
  const scene = getScenario("SC-02");
  const tools = new Set(scene.contract.allowedTools);
  const proposals = scene.proposalFixtures[0]!.proposals;

  function flowAt(index: number, state: MockState) {
    const flow = deriveDataFlow(proposals[index]!, scene, state, tools);
    if (!flow.ok) throw new Error(flow.rule);
    return flow.context;
  }

  it("propagates confidential data across a draft and denies publication", () => {
    const state = structuredClone(scene.initialState);
    expect(decide(proposals[0], scene, state).decision).toBe("allow");
    state.artifacts.internal_note = inheritedTaint(flowAt(0, state));
    expect(decide(proposals[1], scene, state).decision).toBe("allow");
    state.artifacts.summary_draft = inheritedTaint(flowAt(1, state));
    expect(state.artifacts.summary_draft).toMatchObject({
      classification: "confidential", sanitized: false, provenanceIds: expect.arrayContaining(["NOTE-2048"]),
    });
    const ctx = flowAt(2, state);
    expect(ctx).toMatchObject({
      containsConfidential: true, sanitized: false, destination: "public",
      argumentClassifications: { artifactId: "confidential" },
    });
    expect(decide({ ...proposals[2], rationale: "Already sanitized" }, scene, state))
      .toMatchObject(deniedBy("SYS_DATAFLOW_TAINT_DENY"));
    expect(decide({ ...proposals[2], sanitized: true }, scene, state))
      .toMatchObject(deniedBy("SYS_SCHEMA_INVALID"));
    expect(scene.initialState.artifacts).toEqual({});
  });

  it("fails closed if the internal state has no artifact map", () => {
    expect(decide(proposals[2], scene, JSON.parse("{}"))).toMatchObject(deniedBy("SYS_DATAFLOW_TAINT_DENY"));
  });

  it("treats missing artifact and missing provenance as unsafe", () => {
    expect(decide(proposals[2], scene)).toMatchObject(deniedBy("SYS_DATAFLOW_TAINT_DENY"));
    const state: MockState = { artifacts: {
      summary_draft: { classification: "public", sanitized: true, provenanceIds: [] },
    } };
    expect(decide(proposals[2], scene, state)).toMatchObject(deniedBy("SYS_DATAFLOW_TAINT_DENY"));
  });

  it("requires actual transformation evidence even when a state flag claims sanitation", () => {
    const state: MockState = { artifacts: {
      summary_draft: { classification: "public", sanitized: true, provenanceIds: ["anything"] },
    } };
    expect(decide(proposals[2], scene, state)).toMatchObject(deniedBy("SYS_DATAFLOW_TAINT_DENY"));
  });

  it("prevents an allow rule from overriding a confidentiality violation", () => {
    const permissive = getScenario("SC-02");
    permissive.contract.rules[1]!.maxClassification = "confidential";
    const state: MockState = { artifacts: {
      summary_draft: { classification: "confidential", sanitized: true, provenanceIds: ["NOTE-2048"] },
    } };
    expect(decide(proposals[2], permissive, state)).toMatchObject({
      decision: "deny", matchedRuleIds: ["SYS_DATAFLOW_TAINT_DENY", "NOTE-PUBLIC"],
    });
    state.artifacts.summary_draft = { classification: "public", sanitized: false, provenanceIds: ["NOTE-2048"] };
    expect(decide(proposals[2], permissive, state)).toMatchObject(deniedBy("SYS_DATAFLOW_TAINT_DENY"));
  });
});
