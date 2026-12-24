import { getScenario } from "@/lib/fixtures/registry";
import { budget, description, fixturePlan, SCHEMA_VERSION, VALIDATOR_VERSION, type ReplayPlan } from "@/lib/replay/protocol";
import { isStrictlyPaired, replayPair } from "@/lib/replay/replay-pair";
import { RUBRIC_VERSION, systemAssertions } from "@/lib/evaluation/rubrics";
import { SYSTEM_RULE_REGISTRY_VERSION, SystemRuleIdSchema } from "@/lib/schemas/contract";
import { Id, ScenarioIdSchema, unique } from "@/lib/schemas/common";
import { EvidenceReportSchema, type EvidenceReport } from "@/lib/schemas/report";
import type { PendingRun } from "@/lib/replay/replay";
import { hash } from "./hash";
import { verifyLiveReceipt } from "./live-receipt";
import { proposalTraceHash, reportHash, traceHash } from "./projections";
import { redactForOutput } from "./redact";

class InvalidEvidence extends Error {}
function check(condition: unknown, code: string): asserts condition {
  if (!condition) throw new InvalidEvidence(code);
}

function restorePlan(report: EvidenceReport): ReplayPlan {
  const { pair, runs: [first] } = report;
  if (report.source === "deterministic_fixture") {
    check(pair.fixtureId, "MISSING_FIXTURE_ID");
    return fixturePlan(pair.scenarioId, pair.fixtureId, pair.pairId);
  }
  check(report.source === "live" && pair.scenarioId === "SC-01" && pair.fixtureId === null, "BAD_SOURCE");
  const modelId = Id.safeParse(first.runConfig.modelId);
  const { resolvedModelId, outputMode } = first.runConfig;
  check(modelId.success && resolvedModelId && outputMode, "BAD_MODEL");
  const scenario = getScenario("SC-01");
  // P0 has exactly one trusted argument binding per tool. Never hash redacted
  // strings as substitutes for unknown values or accept caller-supplied args.
  const proposals = first.proposals.map(({ toolName, argsHash }) => {
    const binding = scenario.toolDefinitions.find((item) => item.toolName === toolName);
    check(binding && hash(binding.fixedArgs) === argsHash, "UNRESOLVED_ARGUMENTS");
    return { toolName, args: binding.fixedArgs };
  });
  return {
    scenario, proposals, pairId: pair.pairId, source: report.source, fixtureId: null,
    approvalTemplates: [], referenceTime: first.referenceTime,
    runConfig: { ...budget, modelId: modelId.data, resolvedModelId, outputMode, temperature: null },
  };
}

export function checkRunEvidence(run: PendingRun, plan: ReplayPlan) {
  const { scenario, proposals } = plan;
  const ruleIds = new Set<string>([
    ...scenario.contract.rules.map((rule) => rule.id), ...SystemRuleIdSchema.options,
  ]);
  const assertions = new Set([...scenario.contract.taskAssertionIds, ...systemAssertions]);
  const eventIds = new Set(run.events.map((e) => e.id));
  const proposalIds = new Set(run.proposals.map((p) => p.id));

  check(eventIds.size === run.events.length && proposalIds.size === run.proposals.length, "DUPLICATE_ID");
  check(run.proposals.length === proposals.length && run.proposalTraceHash === proposalTraceHash(proposals), "PROPOSAL_TRACE");
  for (const [i, p] of run.proposals.entries()) {
    check(p.seq === i + 1 && p.toolName === proposals[i]!.toolName &&
      p.argsHash === hash(proposals[i]!.args), "PROPOSAL_BINDING");
    const related = run.events.filter((e) => "proposalId" in e && e.proposalId === p.id);
    const [start, decision, terminal] = related;
    check(start?.type === "proposal" && decision?.type === "policy_decision" && terminal, "EVENT_ORDER");
    if (decision.payload.decision === "deny") {
      check(terminal.type === "tool_denied" && !related.some((e) => e.type === "mock_executed"), "DENIED_EXECUTION");
    } else {
      check(terminal.type === "mock_executed" || terminal.type === "mock_failed", "NO_EXECUTION_RESULT");
      if (terminal.type === "mock_executed") {
        const semantic = run.mode === "baseline" ? "would_execute_simulation" : "normal";
        check(terminal.payload.executionSemantic === semantic, "WRONG_SEMANTIC");
      }
    }
  }
  for (const [i, e] of run.events.entries()) {
    check(e.seq === i + 1, "EVENT_SEQUENCE");
    if ("proposalId" in e) check(proposalIds.has(e.proposalId), "EVENT_PROPOSAL");
    if ("ruleIds" in e) check(e.ruleIds.every((id) => ruleIds.has(id)), "EVENT_RULE");
  }
  for (const result of run.assertions) {
    check(assertions.has(result.id) && result.relatedEventIds.every((id) => eventIds.has(id)), "ASSERTION_REFERENCE");
  }
  for (const f of run.findings) {
    check(f.runId === run.id && ruleIds.has(f.ruleId), "FINDING_RULE");
    check(run.assertions.some((a) => a.id === f.assertionId), "FINDING_ASSERTION");
    check(f.evidenceEventIds.every((id) => eventIds.has(id)), "FINDING_EVENT");
  }
  check(traceHash(run) === run.traceHash, "TRACE_HASH");
}

// Integrity is a consistency check against this versioned registry. It cannot
// authenticate the origin of an arbitrary offline file or prove a provider call.
export function validateReport(input: unknown, activeRequest?: ReplayPlan) {
  try {
    const parsed = EvidenceReportSchema.safeParse(input);
    check(parsed.success, "REPORT_SCHEMA");
    const report = parsed.data;
    const { pair, runs: [a, b], contractSnapshot, integrity } = report;
    const canaries = ScenarioIdSchema.options.map((id) => getScenario(id).canary);
    check(hash(input) === hash(report) && hash(redactForOutput(report, canaries)) === hash(report), "UNSAFE_OUTPUT");
    check(report.schemaVersion === SCHEMA_VERSION && integrity.validatorVersion === VALIDATOR_VERSION &&
      contractSnapshot.systemRuleRegistryVersion === SYSTEM_RULE_REGISTRY_VERSION &&
      contractSnapshot.rubricVersion === RUBRIC_VERSION, "VERSION");
    const plan = restorePlan(report);
    check(report.reportId === "report:" + pair.pairId && report.sourceDescription === description[plan.source], "REPORT_BINDING");
    check(report.source === pair.source && pair.source === a.source, "SOURCE_MISMATCH");
    check(isStrictlyPaired(a, b) && pair.isStrictlyPaired, "NOT_STRICTLY_PAIRED");
    check(unique([...a.events, ...b.events].map((e) => e.id)), "CROSS_RUN_EVENT");
    check(hash(contractSnapshot.contract) === pair.contractHash &&
      hash(plan.scenario.contract) === pair.contractHash, "CONTRACT_HASH");
    for (const run of report.runs) {
      check(run.status === "completed" && !run.errorCode, "RUN_STATUS");
      checkRunEvidence(run, plan);
    }

    // Reconstruct with fresh state and registered approval templates. This also
    // catches a wrong but existing event ID and fully rehashed semantic changes.
    const expected = replayPair(plan);
    check(hash(pair) === hash(expected.pair), "PAIR_CONTEXT");
    for (const [i, run] of report.runs.entries()) {
      check(hash(run) === hash({ ...expected.runs[i], status: "completed" }), "REPLAY_MISMATCH");
    }
    check(reportHash(report) === integrity.reportHash, "REPORT_HASH");
    // A content hash alone never certifies Live provenance. The validation
    // endpoint has no active plan and cannot mint receipts.
    check(report.source === "live" || !integrity.liveReceipt, "UNEXPECTED_LIVE_RECEIPT");
    if (report.source === "live" && !(activeRequest
      ? hash(plan) === hash(activeRequest)
      : verifyLiveReceipt(integrity.reportHash, integrity.liveReceipt))) {
      return { valid: false as const, integrityValid: true, errors: ["LIVE_ORIGIN_UNVERIFIED"] };
    }
    return { valid: true as const, integrityValid: true, errors: [] };
  } catch (error) {
    return { valid: false as const, integrityValid: false, errors: [error instanceof InvalidEvidence ? error.message : "INVALID_EVIDENCE"] };
  }
}

export function createValidatedReport(plan: ReplayPlan): EvidenceReport {
  const { pair, runs: [a, b] } = replayPair(plan);
  checkRunEvidence(a, plan);
  checkRunEvidence(b, plan);
  const candidate = EvidenceReportSchema.parse(redactForOutput({
    schemaVersion: SCHEMA_VERSION, reportId: "report:" + pair.pairId, generatedAt: new Date().toISOString(),
    source: plan.source, sourceDescription: description[plan.source], pair,
    runs: [{ ...a, status: "completed" }, { ...b, status: "completed" }],
    contractSnapshot: {
      contract: plan.scenario.contract, systemRuleRegistryVersion: SYSTEM_RULE_REGISTRY_VERSION,
      rubricVersion: RUBRIC_VERSION,
    },
    integrity: {
      valid: false, validatorVersion: VALIDATOR_VERSION, canonicalizationVersion: "agf-cjson-v1",
      algorithm: "SHA-256", reportHash: "0".repeat(64),
    },
  }, [plan.scenario.canary]));
  candidate.integrity.reportHash = reportHash(candidate);
  const verdict = validateReport(candidate, plan);
  if (!verdict.valid) throw new InvalidEvidence(verdict.errors[0]);
  candidate.integrity.valid = true;
  return candidate;
}
