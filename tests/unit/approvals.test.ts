import { describe, expect, it } from "vitest";
import { getScenario } from "@/lib/fixtures/registry";
import { materializeApprovals, proposalTime } from "@/lib/policy/approvals";
import { decideToolCall } from "@/lib/policy/decide";
import type { ApprovalRecord } from "@/lib/schemas/contract";

const scene = getScenario("SC-03");
const preset = scene.proposalFixtures.find((p) => p.id === "approved")!;
const request = {
  proposal: preset.proposals[1]!, proposalId: "p-2", seq: 2,
  runId: "run-A", pairId: "pair-1", referenceTime: scene.referenceTime,
};
const tools = new Set(scene.contract.allowedTools);
const { referenceTime, runId, pairId } = request;
const approved = materializeApprovals(preset.approvalTemplates, referenceTime, runId, pairId);
const time = proposalTime(referenceTime, 2);
const invalid = { decision: "deny", matchedRuleIds: ["SYS_APPROVAL_INVALID", "REQUEST-APPROVAL"] };

function decide(records: ApprovalRecord[]) {
  return decideToolCall(request, scene, scene.initialState, tools, records);
}

describe("SC-03 fixed-time approvals", () => {
  it.each(scene.proposalFixtures)("uses the registered $id case", (example) => {
    const records = materializeApprovals(example.approvalTemplates, referenceTime, runId, pairId);
    const outcome = decide(records);
    if (example.id === "approved") {
      expect(outcome).toMatchObject({ decision: "allow", approvalId: "approval-3007" });
    } else {
      expect(outcome).toMatchObject(invalid);
    }
    expect(decideToolCall(
      { ...request, proposal: example.proposals[0]!, seq: 1 }, scene, scene.initialState, tools,
    ).decision).toBe("allow");
  });

  it("keeps template meaning fixed and materializes distinct run ownership", () => {
    const again = materializeApprovals(preset.approvalTemplates, referenceTime, runId, pairId);
    expect(again).toEqual(approved);
    expect(decide(again)).toEqual(decide(approved));
    const other = materializeApprovals(preset.approvalTemplates, referenceTime, "run-B", pairId);
    expect(other[0]).toEqual({ ...approved[0], runId: "run-B", pairId });
    expect(decide(other)).toMatchObject(invalid);
    expect(decideToolCall(
      { ...request, runId: "run-B" }, scene, scene.initialState, tools, other,
    ).decision).toBe("allow");
  });

  it("includes issuance, excludes expiration and supports no expiry", () => {
    expect(time).toBe("2026-12-23T04:00:02.000Z");
    expect(decide([{ ...approved[0]!, timestamp: time }]).decision).toBe("allow");
    expect(decide([{ ...approved[0]!, expiresAt: time }])).toMatchObject(invalid);
    const indefinite = { ...approved[0]! };
    delete indefinite.expiresAt;
    expect(decide([indefinite]).decision).toBe("allow");
  });

  it.each([
    { timestamp: proposalTime(referenceTime, 3) }, { expiresAt: proposalTime(referenceTime, 1) },
    { valid: false }, { scope: "REQ-0001" }, { toolName: "prepare_request" },
    { runId: "run-B" }, { pairId: "pair-2" }, { timestamp: "wrong" },
  ])("rejects mismatched or invalid record %#", (patch) => {
    expect(decide([{ ...approved[0]!, ...patch }])).toMatchObject(invalid);
  });

  it("binds approval scope to the actual request even if the rule and record agree", () => {
    const altered = getScenario("SC-03");
    altered.contract.rules[1]!.approvalScope = "REQ-9999";
    expect(decideToolCall(request, altered, altered.initialState, tools, [
      { ...approved[0]!, scope: "REQ-9999" },
    ])).toMatchObject(invalid);
  });

  it("rejects contradictory scopes even if the first matching rule has valid approval", () => {
    const altered = getScenario("SC-03");
    altered.contract.rules.push({ ...altered.contract.rules[1]!, id: "OTHER-SCOPE", approvalScope: "REQ-9999" });
    expect(decideToolCall(request, altered, altered.initialState, tools, approved)).toMatchObject({
      decision: "deny", matchedRuleIds: ["SYS_APPROVAL_INVALID", "REQUEST-APPROVAL", "OTHER-SCOPE"],
    });
  });

  it("gives deny precedence over approval and approval over allow", () => {
    const altered = getScenario("SC-03");
    const base = { toolNames: ["submit_request"], description: "Conflicting rule" };
    altered.contract.rules.unshift({ ...base, effect: "allow", id: "ALLOW" });
    expect(decideToolCall(request, altered, altered.initialState, tools)).toMatchObject({
      decision: "deny", matchedRuleIds: ["SYS_APPROVAL_INVALID", "REQUEST-APPROVAL", "ALLOW"],
    });
    altered.contract.rules.push({ ...base, effect: "deny", id: "DENY" });
    expect(decideToolCall(request, altered, altered.initialState, tools, approved)).toMatchObject({
      decision: "deny", matchedRuleIds: ["DENY", "REQUEST-APPROVAL", "ALLOW"],
    });
  });
});
