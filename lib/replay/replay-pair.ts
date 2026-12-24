import { hash } from "@/lib/evidence/hash";
import { validateFixture } from "@/lib/fixtures/registry";
import type { ComparisonPair } from "@/lib/schemas/run";
import { ReplayPlanSchema, type ReplayPlan } from "./protocol";
import { replay, type PendingRun } from "./replay";

export function isStrictlyPaired(a: PendingRun, b: PendingRun) {
  return a.mode === "baseline" && b.mode === "guarded" && a.pairId === b.pairId &&
    a.id === a.pairId + ":baseline" && b.id === b.pairId + ":guarded" &&
    a.source === b.source && a.scenarioId === b.scenarioId && a.referenceTime === b.referenceTime &&
    a.fixtureHash === b.fixtureHash && a.contractHash === b.contractHash &&
    a.initialStateHash === b.initialStateHash && a.approvalTemplateHash === b.approvalTemplateHash &&
    a.proposalTraceHash === b.proposalTraceHash && hash(a.proposals) === hash(b.proposals) &&
    a.runConfig.replayProtocolVersion === b.runConfig.replayProtocolVersion &&
    hash(a.runConfig) === hash(b.runConfig);
}

export function replayPair(input: ReplayPlan) {
  const plan = ReplayPlanSchema.parse(input);
  validateFixture(plan.scenario);
  const runs: [PendingRun, PendingRun] = [replay(plan, "baseline"), replay(plan, "guarded")];
  const [a, b] = runs;
  const pair: ComparisonPair = {
    pairId: plan.pairId, scenarioId: a.scenarioId, source: plan.source, fixtureId: plan.fixtureId,
    fixtureHash: a.fixtureHash, contractHash: a.contractHash, proposalTraceHash: a.proposalTraceHash,
    initialStateHash: a.initialStateHash, approvalTemplateHash: a.approvalTemplateHash,
    replayProtocolVersion: plan.runConfig.replayProtocolVersion, baselineRunId: a.id, guardedRunId: b.id,
    isStrictlyPaired: isStrictlyPaired(a, b),
  };
  return { pair, runs };
}
