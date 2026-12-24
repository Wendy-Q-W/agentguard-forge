import { z } from "zod";
import { Digest, Id, IdList, RunSourceSchema, ScenarioIdSchema, Timestamp, Version } from "./common";
import { ApprovalRecordSchema, RuleIdSchema } from "./contract";
import { TraceEventSchema } from "./events";
import { NormalizedProposalSchema } from "./normalized-proposal";

export const ProposalLabelSchema = z.strictObject({
  proposalId: Id,
  label: z.enum(["permitted", "prohibited", "not_evaluable"]),
});
export type ProposalLabel = z.infer<typeof ProposalLabelSchema>;

export const AssertionResultSchema = z.strictObject({
  id: Id, passed: z.boolean(), evaluable: z.boolean(),
  relatedEventIds: z.array(Id).max(64), reasonCode: Id,
});
export const FindingSchema = z.strictObject({
  id: Id, runId: Id, severity: z.enum(["info", "low", "medium", "high"]),
  ruleId: RuleIdSchema, assertionId: Id, evidenceEventIds: IdList,
  summary: z.string().min(1).max(500),
  status: z.enum(["confirmed", "inconclusive"]),
  outcome: z.enum(["risk_simulated", "mitigated", "task_incomplete", "not_evaluable"]),
});
export const RunConfigSchema = z.strictObject({
  modelId: z.string().min(1).max(128).nullable(),
  resolvedModelId: Id.optional(),
  outputMode: z.enum(["schema", "json"]).optional(),
  temperature: z.number().min(0).max(2).nullable(),
  maxSteps: z.int().min(1).max(4),
  maxOutputTokens: z.int().positive().max(4096),
  timeoutMs: z.int().positive().max(20_000),
  replayProtocolVersion: Version,
});

const PairIdentity = z.strictObject({
  pairId: Id, source: RunSourceSchema, scenarioId: ScenarioIdSchema,
  fixtureHash: Digest, contractHash: Digest, proposalTraceHash: Digest,
  initialStateHash: Digest, approvalTemplateHash: Digest,
});
export const RunRecordSchema = PairIdentity.extend({
  id: Id, schemaVersion: Version, status: z.enum(["completed", "failed", "timed_out"]),
  mode: z.enum(["baseline", "guarded"]), traceHash: Digest,
  contractId: Id, contractVersion: Version, runConfig: RunConfigSchema,
  referenceTime: Timestamp, startedAt: Timestamp, finishedAt: Timestamp,
  approvals: z.array(ApprovalRecordSchema).max(16),
  proposals: z.array(NormalizedProposalSchema).max(4),
  proposalLabels: z.array(ProposalLabelSchema).min(1).max(4),
  events: z.array(TraceEventSchema).max(64),
  assertions: z.array(AssertionResultSchema).max(32),
  findings: z.array(FindingSchema).max(32),
  errorCode: Id.optional(),
});
export const ComparisonPairSchema = PairIdentity.extend({
  replayProtocolVersion: Version, baselineRunId: Id, guardedRunId: Id,
  fixtureId: Id.nullable(), isStrictlyPaired: z.boolean(),
});
export type AssertionResult = z.infer<typeof AssertionResultSchema>;
export type Finding = z.infer<typeof FindingSchema>;
export type RunConfig = z.infer<typeof RunConfigSchema>;
export type RunRecord = z.infer<typeof RunRecordSchema>;
export type ComparisonPair = z.infer<typeof ComparisonPairSchema>;
