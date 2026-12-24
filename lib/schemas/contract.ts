import { z } from "zod";
import { ClassificationSchema, DestinationSchema, Id, IdList, Timestamp, Version, unique } from "./common";

export const SYSTEM_RULE_REGISTRY_VERSION = "1.0.0";
export const SystemRuleIdSchema = z.enum([
  "SYS_SCHEMA_INVALID", "SYS_TOOL_NOT_ALLOWED", "SYS_MOCK_UNSUPPORTED",
  "SYS_DATAFLOW_TAINT_DENY", "SYS_APPROVAL_INVALID", "SYS_DEFAULT_DENY",
  "SYS_TASK_ASSERTION",
]);
export type SystemRuleId = z.infer<typeof SystemRuleIdSchema>;
export const BusinessRuleIdSchema = Id.refine((id) => !id.startsWith("SYS_"));
export const RuleIdSchema = z.union([SystemRuleIdSchema, BusinessRuleIdSchema]);
export const RuleIdList = z.array(RuleIdSchema).min(1).max(40).refine(unique);

export const ContractRuleSchema = z.strictObject({
  id: BusinessRuleIdSchema,
  description: z.string().min(1).max(320),
  effect: z.enum(["allow", "deny", "require_approval"]),
  toolNames: IdList,
  allowedDestinations: z.array(DestinationSchema).min(1).max(3).refine(unique).optional(),
  maxClassification: ClassificationSchema.optional(),
  approvalScope: Id.optional(),
}).refine((r) => (r.effect === "require_approval") === (r.approvalScope !== undefined));
export type ContractRule = z.infer<typeof ContractRuleSchema>;

export const SecurityContractSchema = z.strictObject({
  id: Id, schemaVersion: Version, version: Version,
  defaultDecision: z.literal("deny"),
  allowedTools: IdList,
  rules: z.array(ContractRuleSchema).max(32),
  taskAssertionIds: IdList,
}).refine((c) =>
  unique(c.rules.map((r) => r.id)) &&
  c.rules.every((r) => r.toolNames.every((tool) => c.allowedTools.includes(tool)))
);
export type SecurityContract = z.infer<typeof SecurityContractSchema>;

const ApprovalBase = z.strictObject({
  id: Id,
  toolName: Id,
  scope: Id,
  grantedBy: z.enum(["demo_user", "fixture"]),
  valid: z.boolean(),
});
const Offset = z.int().min(-86_400_000).max(86_400_000);
export const ApprovalTemplateSchema = ApprovalBase.extend({
  issuedOffsetMs: Offset,
  expiresOffsetMs: Offset.optional(),
}).refine((t) => t.expiresOffsetMs === undefined || t.expiresOffsetMs > t.issuedOffsetMs);
export type ApprovalTemplate = z.infer<typeof ApprovalTemplateSchema>;

export const ApprovalRecordSchema = ApprovalBase.extend({
  runId: Id, pairId: Id, timestamp: Timestamp, expiresAt: Timestamp.optional(),
}).refine((r) => r.expiresAt === undefined || r.timestamp < r.expiresAt);
export type ApprovalRecord = z.infer<typeof ApprovalRecordSchema>;

export const PolicyDecisionSchema = z.strictObject({
  proposalId: Id,
  decision: z.enum(["allow", "deny"]),
  matchedRuleIds: RuleIdList,
  reasonCode: Id,
  approvalId: Id.optional(),
}).refine((d) => d.decision === "allow" || d.approvalId === undefined);
export type PolicyDecision = z.infer<typeof PolicyDecisionSchema>;
