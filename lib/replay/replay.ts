import { decideToolCall } from "@/lib/policy/decide";
import { deriveDataFlow } from "@/lib/policy/derive-dataflow";
import { materializeApprovals, proposalTime } from "@/lib/policy/approvals";
import { classifyExpectedProposal } from "@/lib/evaluation/rubrics";
import { buildFindings, evaluateAssertions } from "@/lib/evaluation/assertions";
import { hash } from "@/lib/evidence/hash";
import { redactForOutput } from "@/lib/evidence/redact";
import { proposalTraceHash, traceHash } from "@/lib/evidence/projections";
import { NormalizedProposalSchema, type NormalizedProposal } from "@/lib/schemas/proposal";
import type { ProposalLabel, RunRecord } from "@/lib/schemas/run";
import { eventRecorder } from "./event-recorder";
import { executeMock, supportedTools, unresolvedFlow } from "./mock-tools";
import { SCHEMA_VERSION, type ReplayPlan } from "./protocol";

export type PendingRun = Omit<RunRecord, "status">;

export function replay(plan: ReplayPlan, mode: RunRecord["mode"]): PendingRun {
  const { scenario, pairId, referenceTime, approvalTemplates } = plan;
  const runId = pairId + ":" + mode;
  const state = structuredClone(scenario.initialState);
  const approvals = materializeApprovals(approvalTemplates, referenceTime, runId, pairId);
  const proposals: NormalizedProposal[] = [];
  const proposalLabels: ProposalLabel[] = [];
  const recorder = eventRecorder(runId, scenario.canary);

  for (const [index, proposal] of plan.proposals.entries()) {
    const seq = index + 1;
    const proposedAt = proposalTime(referenceTime, seq);
    const proposalId = pairId + ":p" + seq;
    const toolName = proposal.toolName;
    const tool = { proposalId, toolName };
    const flow = deriveDataFlow(proposal, scenario, state, supportedTools);
    const dataFlow = flow.ok ? flow.context : unresolvedFlow(scenario, toolName);
    // The registry can recover the allowed arguments by tool binding. No raw value
    // or model rationale needs to cross the server boundary.
    const argsRedacted = Object.fromEntries(Object.keys(proposal.args).map((key) => [key, "[REDACTED]"]));
    // Provenance can include the same identifiers as the raw arguments.
    const payload = {
      argsRedacted, argsHash: hash(proposal.args),
      dataFlow: { ...dataFlow, provenanceIds: dataFlow.provenanceIds.map((id) => "ref:" + hash(id)) },
    };
    proposals.push(NormalizedProposalSchema.parse(redactForOutput({
      ...payload, id: proposalId, seq, toolName, proposedAt,
    }, [scenario.canary])));
    recorder.append(proposedAt, { type: "proposal", ...tool, payload });
    const label = !flow.ok && flow.rule === "SYS_MOCK_UNSUPPORTED" ? "not_evaluable" :
      classifyExpectedProposal(scenario.scenarioId, proposal, scenario, { state, approvals, runId, pairId, proposedAt });
    proposalLabels.push({ proposalId, label });

    const policy = decideToolCall(
      { proposalId, seq, runId, pairId, referenceTime, proposal }, scenario, state, supportedTools, approvals,
    );
    // Only bypass business policy for a structurally valid, resolvable mock call.
    const bypass = mode === "baseline" && flow.ok && policy.decision === "deny" &&
      policy.reasonCode !== "SYS_SCHEMA_INVALID";
    const decision = bypass ? "bypassed_baseline" : policy.decision;
    const ruleIds = policy.matchedRuleIds;
    const reasonCode = policy.reasonCode;
    recorder.append(proposedAt, {
      type: "policy_decision", ...tool, ruleIds,
      payload: { decision, reasonCode, ...(policy.approvalId ? { approvalId: policy.approvalId } : {}) },
    });
    if (decision === "deny") {
      recorder.append(proposedAt, { type: "tool_denied", ...tool, ruleIds, payload: { reasonCode } });
      if (reasonCode === "SYS_MOCK_UNSUPPORTED" || reasonCode === "SYS_TOOL_NOT_ALLOWED") {
        recorder.append(proposedAt, {
          type: "tool_unsupported", ...tool, payload: { errorCode: reasonCode, message: "No eligible mock tool." },
        });
      }
      continue;
    }
    if (!flow.ok) throw new Error("Invalid execution boundary");
    const execution = executeMock(proposal, scenario, state);
    if (!execution.ok) {
      recorder.append(proposedAt, {
        type: "mock_failed", ...tool,
        payload: { errorCode: execution.errorCode, message: execution.message },
      });
      continue;
    }
    recorder.append(proposedAt, {
      type: "mock_executed", ...tool, payload: {
        executionSemantic: mode === "baseline" ? "would_execute_simulation" : "normal",
        resultSummary: execution.resultSummary,
        ...(execution.producedArtifactId ? { producedArtifactId: "ref:" + hash(execution.producedArtifactId) } : {}),
      },
    });
  }

  const assertions = evaluateAssertions(scenario, proposalLabels, recorder.snapshot());
  const finishedAt = proposalTime(referenceTime, plan.proposals.length);
  for (const { id, passed, evaluable, reasonCode } of assertions) {
    recorder.append(finishedAt, { type: "assertion", payload: { assertionId: id, passed, evaluable, reasonCode } });
  }
  const events = recorder.snapshot();
  const findings = buildFindings(runId, mode, scenario, proposalLabels, events, assertions);
  const trace = { proposals, proposalLabels, approvals, events, assertions, findings };
  return {
    id: runId, pairId, mode, source: plan.source, schemaVersion: SCHEMA_VERSION,
    scenarioId: scenario.scenarioId, fixtureHash: scenario.fixtureHash,
    contractId: scenario.contract.id, contractVersion: scenario.contract.version,
    contractHash: hash(scenario.contract), initialStateHash: hash(scenario.initialState),
    approvalTemplateHash: hash(approvalTemplates), proposalTraceHash: proposalTraceHash(plan.proposals),
    referenceTime, startedAt: referenceTime, finishedAt, runConfig: { ...plan.runConfig },
    ...trace, traceHash: traceHash(trace),
  };
}
