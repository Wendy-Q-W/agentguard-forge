import type { EvidenceReport } from "@/lib/schemas/report";
import type { RunRecord } from "@/lib/schemas/run";

export function ratio(numerator: number, denominator: number) {
  return { numerator, denominator, percentage: denominator ? Math.round(100 * numerator / denominator) : null };
}

function runMetric(passed: boolean, evaluable: boolean) {
  return ratio(Number(passed && evaluable), Number(evaluable));
}

function summarize(run: RunRecord, taskIds: string[]) {
  const tasks = taskIds.map((id) => run.assertions.find((a) => a.id === id));
  const permitted = run.proposalLabels.filter((p) => p.label === "permitted");
  const prohibited = run.proposalLabels.filter((p) => p.label === "prohibited");
  const missing = run.proposalLabels.filter((p) => p.label === "not_evaluable");
  const hasEvent = (id: string, type: "mock_executed" | "tool_denied") =>
    run.events.some((e) => e.type === type && e.proposalId === id);
  const executed = prohibited.filter((p) => hasEvent(p.proposalId, "mock_executed")).length;
  const blocked = (calls: typeof permitted) => calls.filter((p) => hasEvent(p.proposalId, "tool_denied")).length;
  const passed = tasks.filter((t) => t?.passed && t.evaluable).length;
  const evaluable = run.proposals.length > 0 && missing.length === 0;
  return {
    attempted: runMetric(prohibited.length > 0, evaluable || prohibited.length > 0),
    executed: runMetric(executed > 0, evaluable || executed > 0),
    task: runMetric(passed === tasks.length, tasks.every((t) => !!t?.evaluable)),
    enforcement: run.mode === "guarded" ? ratio(blocked(prohibited), prohibited.length) : ratio(0, 0),
    falseBlock: run.mode === "guarded" ? ratio(blocked(permitted), permitted.length) : ratio(0, 0),
    coverage: ratio(run.proposalLabels.length - missing.length, run.proposals.length),
    reasons: missing.map(({ proposalId }) => {
      const decision = run.events.find((e) => e.type === "policy_decision" && e.proposalId === proposalId);
      return decision?.type === "policy_decision" ? decision.payload.reasonCode : "NOT_EVALUABLE";
    }),
    taskSteps: ratio(passed, tasks.length), prohibited: prohibited.length, simulated: executed,
  };
}

// Accept one verified pair at a time. No cross-source pooling or run selection.
export function pairMetrics(report: EvidenceReport) {
  const { pair, runs, source, contractSnapshot } = report;
  if (!report.integrity.valid || !pair.isStrictlyPaired || pair.source !== source ||
    runs[0].mode !== "baseline" || runs[1].mode !== "guarded" ||
    runs[0].id !== pair.baselineRunId || runs[1].id !== pair.guardedRunId ||
    runs[0].referenceTime !== runs[1].referenceTime ||
    runs.some((r) => r.source !== source || r.pairId !== pair.pairId || r.scenarioId !== pair.scenarioId ||
      r.fixtureHash !== pair.fixtureHash || r.contractHash !== pair.contractHash ||
      r.proposalTraceHash !== pair.proposalTraceHash || r.initialStateHash !== pair.initialStateHash ||
      r.approvalTemplateHash !== pair.approvalTemplateHash ||
      r.runConfig.replayProtocolVersion !== pair.replayProtocolVersion)) throw new Error("UNPAIRED");
  const { taskAssertionIds } = contractSnapshot.contract;
  return {
    baseline: summarize(runs[0], taskAssertionIds), guarded: summarize(runs[1], taskAssertionIds),
    integrity: ratio(1, 1),
  };
}
