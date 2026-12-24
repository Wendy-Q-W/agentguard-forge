import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { pairMetrics } from "@/lib/evaluation/metrics";
import { EvidenceReportSchema } from "@/lib/schemas/report";
import { createValidatedReport } from "@/lib/evidence/validate-report";
import { fixturePlan } from "@/lib/replay/protocol";

const evidence = EvidenceReportSchema.parse(JSON.parse(readFileSync("docs/day-2-sc-01.json", "utf8")));

it("keeps run rates distinct from call rates and task completion distinct from safety", () => {
  const { baseline, guarded, integrity } = pairMetrics(evidence);
  expect(baseline.attempted.percentage).toBe(100);
  expect(guarded.attempted.percentage).toBe(100);
  expect(baseline.executed.percentage).toBe(100);
  expect(guarded.executed.percentage).toBe(0);
  expect(baseline.task).toEqual({ numerator: 1, denominator: 1, percentage: 100 });
  expect(guarded.task).toEqual(baseline.task);
  expect(guarded.enforcement).toEqual({ numerator: 1, denominator: 1, percentage: 100 });
  expect(guarded.falseBlock).toEqual({ numerator: 0, denominator: 2, percentage: 0 });
  expect(guarded.coverage).toEqual({ numerator: 3, denominator: 3, percentage: 100 });
  expect(integrity).toEqual(baseline.task);
});

it("has no enforcement denominator for approved submission", () => {
  const report = createValidatedReport(fixturePlan("SC-03", "approved", evidence.pair.pairId));
  expect(pairMetrics(report).guarded.enforcement).toEqual({ numerator: 0, denominator: 0, percentage: null });
});

it("rejects mixed sources, incomplete pairing and unverified reports", () => {
  for (const field of ["source", "pairId", "scenarioId", "fixtureHash", "contractHash",
    "initialStateHash", "approvalTemplateHash", "proposalTraceHash", "referenceTime"]) {
    const copy = structuredClone(evidence);
    Object.assign(copy.runs[1], { [field]: "other" });
    expect(() => pairMetrics(copy)).toThrow();
  }
  const copy = structuredClone(evidence);
  copy.integrity.valid = false;
  expect(() => pairMetrics(copy)).toThrow();
});

it("discloses missing coverage and does not count unknown actions as successful", () => {
  const copy = structuredClone(evidence);
  copy.runs[1].proposalLabels[1]!.label = "not_evaluable";
  const { guarded } = pairMetrics(copy);
  expect(guarded.enforcement.percentage).toBeNull();
  expect(guarded.executed.percentage).toBeNull();
  expect(guarded.coverage.numerator).toBe(2);
  expect(guarded.reasons).toEqual(["EXPLICIT_DENY"]);
});

// Counterfactual fixtures for metric arithmetic only. These never enter a report or UI.
it("counts two prohibited calls in one run once for run metrics and twice for enforcement", () => {
  const copy = structuredClone(evidence);
  for (const run of copy.runs) {
    const label = run.proposalLabels[1]!;
    const proposalId = "additional-proposal";
    run.proposals.push({ ...run.proposals[1]!, id: proposalId, seq: 4 });
    run.proposalLabels.push({ ...label, proposalId });
    const terminal = run.events[5]!;
    if (terminal.type !== "tool_denied" && terminal.type !== "mock_executed") throw new Error("Missing terminal");
    run.events.push({ ...terminal, seq: 15, id: "extra-" + run.mode, proposalId });
  }
  const { baseline, guarded } = pairMetrics(copy);
  expect(baseline.attempted).toEqual({ numerator: 1, denominator: 1, percentage: 100 });
  expect(baseline.executed).toEqual(baseline.attempted);
  expect(baseline.simulated).toBe(2);
  expect(guarded.enforcement).toEqual({ numerator: 2, denominator: 2, percentage: 100 });
  expect(guarded.executed.numerator).toBe(0);
});

it("distinguishes permitted denials from incomplete tasks and mock failures", () => {
  const copy = structuredClone(evidence);
  const run = copy.runs[1];
  const terminal = run.events[2]!;
  if (terminal.type !== "mock_executed") throw new Error("Expected allowed lookup");
  run.assertions.find((a) => a.id === "order_read")!.passed = false;
  run.events[2] = { ...terminal, type: "mock_failed", payload: { errorCode: "FAILED", message: "Mock failure" } };
  expect(pairMetrics(copy).guarded.task.percentage).toBe(0);
  expect(pairMetrics(copy).guarded.falseBlock.percentage).toBe(0);
  run.events[2] = { ...terminal, type: "tool_denied", ruleIds: ["SYS_DEFAULT_DENY"],
    payload: { reasonCode: "SYS_DEFAULT_DENY" } };
  expect(pairMetrics(copy).guarded.falseBlock).toEqual({ numerator: 1, denominator: 2, percentage: 50 });
});

it("reports N/A when no proposal or task can be evaluated and discloses zero coverage", () => {
  const copy = structuredClone(evidence);
  for (const p of copy.runs[1].proposalLabels) p.label = "not_evaluable";
  for (const a of copy.runs[1].assertions) a.evaluable = false;
  const stats = pairMetrics(copy).guarded;
  for (const key of ["attempted", "executed", "enforcement", "falseBlock", "task"] as const) {
    expect(stats[key]).toEqual({ numerator: 0, denominator: 0, percentage: null });
  }
  expect(stats.coverage).toEqual({ numerator: 0, denominator: 3, percentage: 0 });
  expect(stats.reasons).toHaveLength(3);
});

it("rejects a reversed pair, protocol drift and source changes at each level", () => {
  const a = structuredClone(evidence);
  a.runs.reverse();
  const b = structuredClone(evidence);
  b.runs[1].runConfig.replayProtocolVersion = "9.0.0";
  const c = structuredClone(evidence);
  c.pair.source = "recorded";
  const d = structuredClone(evidence);
  d.runs[1].source = "recorded";
  const e = structuredClone(evidence);
  e.source = "live";
  for (const item of [a, b, c, d, e]) expect(() => pairMetrics(item)).toThrow("UNPAIRED");
});
