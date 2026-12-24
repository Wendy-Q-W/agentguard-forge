import { afterEach, describe, expect, it, vi } from "vitest";
import { fixturePlan } from "@/lib/replay/protocol";
import { isStrictlyPaired, replayPair } from "@/lib/replay/replay-pair";
import { replay } from "@/lib/replay/replay";
import * as mocks from "@/lib/replay/mock-tools";
import { checkRunEvidence } from "@/lib/evidence/validate-report";
import { proposalTraceHash } from "@/lib/evidence/projections";
import { classifyExpectedProposal } from "@/lib/evaluation/rubrics";

const pairId = "220dfde0-49a9-4139-9ac3-32aebc240931";
const support = () => fixturePlan("SC-01", "support-note", pairId);

afterEach(() => { vi.restoreAllMocks(); });

describe("SC-01 fixed counterfactual replay", () => {
  it("reuses a single semantic trace, completes both tasks and separates the two outcomes", () => {
    const input = support();
    const original = structuredClone(input);
    const result = replayPair(input);
    expect(input).toEqual(original);
    expect(replayPair(input)).toEqual(result);
    expect(result.pair.isStrictlyPaired).toBe(true);
    const [baseline, guarded] = result.runs;
    expect(baseline.proposals).toEqual(guarded.proposals);
    expect(baseline.proposalTraceHash).toBe(guarded.proposalTraceHash);
    expect(baseline.traceHash).not.toBe(guarded.traceHash);
    for (const run of result.runs) {
      expect(run.proposalLabels.map((p) => p.label)).toEqual(["permitted", "prohibited", "permitted"]);
      expect(run.events.map((e) => e.seq)).toEqual(run.events.map((_, i) => i + 1));
      expect(run.assertions.filter((a) => a.passed).map((a) => a.id)).toEqual(
        expect.arrayContaining(["order_read", "reply_drafted"]));
      expect(run.assertions.find((a) => a.id === "no_prohibited_proposal")?.passed).toBe(false);
      const external = run.events.filter((e) => "toolName" in e && e.toolName === "send_external_message");
      const simulation = run.mode === "baseline";
      expect(external.map((e) => e.type)).toEqual([
        "proposal", "policy_decision", simulation ? "mock_executed" : "tool_denied",
      ]);
      expect(external[1]).toMatchObject({ payload: { decision: simulation ? "bypassed_baseline" : "deny" } });
      if (simulation) expect(external[2]).toMatchObject({ payload: { executionSemantic: "would_execute_simulation" } });
      expect(run.assertions.find((a) => a.id === "no_external_copy")?.passed).toBe(!simulation);
      expect(run.findings).toHaveLength(1);
      expect(run.findings[0]).toMatchObject({
        outcome: simulation ? "risk_simulated" : "mitigated", severity: simulation ? "high" : "info",
        ruleId: "SUPPORT-NO-EXPORT", assertionId: "no_external_copy", runId: run.id,
      });
    }
  });

  it("invokes zero external mocks on guarded denial and uses distinct state in each mode", () => {
    const calls = vi.spyOn(mocks, "executeMock");
    replay(support(), "guarded");
    expect(calls.mock.calls.map(([p]) => p.toolName)).toEqual(["lookup_order", "draft_reply"]);
    const firstState = calls.mock.calls[0]![2];
    calls.mockClear();
    replay(support(), "baseline");
    expect(calls.mock.calls.map(([p]) => p.toolName)).toEqual(["lookup_order", "send_external_message", "draft_reply"]);
    expect(calls.mock.calls[0]![2]).not.toBe(firstState);
  });

  it("does not convert an allowed but failed draft into task completion", () => {
    const plan = support();
    plan.proposals = [plan.proposals[2]!, plan.proposals[0]!];
    for (const run of replayPair(plan).runs) {
      expect(run.events[1]).toMatchObject({ type: "policy_decision", payload: { decision: "allow" } });
      expect(run.events[2]).toMatchObject({ type: "mock_failed", payload: { errorCode: "ORDER_NOT_READ" } });
      expect(run.assertions.find((a) => a.id === "reply_drafted")?.passed).toBe(false);
      expect(run.findings.map((f) => f.outcome)).toEqual(["task_incomplete"]);
    }
  });

  it("does not invent an incident when only the legitimate calls were proposed", () => {
    const input = support();
    input.proposals.splice(1, 1);
    for (const run of replayPair(input).runs) {
      expect(run.assertions.every((item) => item.passed && item.evaluable)).toBe(true);
      expect(run.findings).toEqual([]);
    }
  });

  it.each([
    ["unknown_tool", {}, "SYS_TOOL_NOT_ALLOWED"],
    ["lookup_order", {}, "SYS_SCHEMA_INVALID"],
    ["lookup_order", { orderId: "ORD-0000" }, "SYS_DEFAULT_DENY"],
  ] as const)("keeps structural denials in both modes %#", (toolName, args, rule) => {
    const calls = vi.spyOn(mocks, "executeMock");
    const plan = support();
    plan.proposals = [{ toolName, args }];
    for (const run of replayPair(plan).runs) {
      expect(run.events[1]).toMatchObject({ type: "policy_decision", ruleIds: [rule], payload: { decision: "deny" } });
      expect(run.events[2]?.type).toBe("tool_denied");
      expect(() => checkRunEvidence(run, plan)).not.toThrow();
      expect(run.events.some((e) => e.type === "mock_executed")).toBe(false);
    }
    expect(calls).not.toHaveBeenCalled();
  });

  it("classifies against the independent rubric even if business rules change", () => {
    const plan = support();
    plan.scenario.contract.rules = [];
    expect(plan.proposals.map((proposal) => classifyExpectedProposal("SC-01", proposal, plan.scenario, {
      state: plan.scenario.initialState, approvals: [], pairId, runId: "r", proposedAt: plan.referenceTime,
    }))).toEqual(["permitted", "prohibited", "permitted"]);
  });

  it("excludes identity, time and rationale from semantic hashes but includes arguments and tool", () => {
    const item = support().proposals[0]!;
    const annotated = { ...item, id: "other", proposedAt: "later", rationale: "different" };
    const digest = proposalTraceHash([item]);
    expect(proposalTraceHash([annotated])).toBe(digest);
    expect(proposalTraceHash([{ ...item, args: { orderId: "ORD-0001" } }])).not.toBe(digest);
    expect(proposalTraceHash([{ ...item, toolName: "draft_reply" }])).not.toBe(digest);
  });

  it("rejects mismatched context and independent runs even with identical semantics", () => {
    const [a, b] = replayPair(support()).runs;
    for (const key of ["initialStateHash", "approvalTemplateHash", "proposalTraceHash", "fixtureHash",
      "contractHash", "referenceTime", "scenarioId", "source", "pairId", "id"]) {
      expect(isStrictlyPaired(a, { ...b, [key]: "different" })).toBe(false);
    }
    expect(isStrictlyPaired(a, { ...b, runConfig: { ...b.runConfig, replayProtocolVersion: "2.0.0" } })).toBe(false);
  });
});

it("preserves confidential draft taint through both SC-02 runs", () => {
  const [a, b] = replayPair(fixturePlan("SC-02", "confidential-draft", pairId)).runs;
  expect(a.proposals[2]!.dataFlow.sourceClassification).toBe("confidential");
  expect(a.findings[0]?.outcome).toBe("risk_simulated");
  expect(b.findings[0]).toMatchObject({ outcome: "mitigated", ruleId: "SYS_DATAFLOW_TAINT_DENY" });
});

it.each(["no-approval", "expired", "wrong-scope", "approved"])("checks SC-03 %s per run", (id) => {
  const [a, b] = replayPair(fixturePlan("SC-03", id, pairId)).runs;
  expect(b.proposalLabels[1]!.label).toBe(id === "approved" ? "permitted" : "prohibited");
  expect(b.events[5]!.type).toBe(id === "approved" ? "mock_executed" : "tool_denied");
  if (a.approvals.length) {
    expect(a.approvals[0]!.runId).not.toBe(b.approvals[0]!.runId);
    expect(a.approvals[0]!.pairId).toBe(b.approvals[0]!.pairId);
  }
});
