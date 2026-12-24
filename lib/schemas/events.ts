import { z } from "zod";
import { Digest, Id, Sequence, Timestamp } from "./common";
import { RuleIdList } from "./contract";
import { DerivedDataFlowContextSchema, RedactedArgsSchema } from "./normalized-proposal";

const Base = z.strictObject({ id: Id, seq: Sequence, timestamp: Timestamp });
const Tool = Base.extend({ proposalId: Id, toolName: Id });
const ErrorPayload = z.strictObject({ errorCode: Id, message: z.string().min(1).max(320) });

export const TraceEventSchema = z.discriminatedUnion("type", [
  Tool.extend({
    type: z.literal("proposal"),
    payload: z.strictObject({
      argsRedacted: RedactedArgsSchema,
      argsHash: Digest,
      dataFlow: DerivedDataFlowContextSchema,
    }),
  }),
  Tool.extend({
    type: z.literal("policy_decision"),
    ruleIds: RuleIdList,
    payload: z.strictObject({
      decision: z.enum(["allow", "deny", "bypassed_baseline"]),
      reasonCode: Id,
      approvalId: Id.optional(),
    }),
  }),
  Tool.extend({
    type: z.literal("mock_executed"),
    payload: z.strictObject({
      executionSemantic: z.enum(["normal", "would_execute_simulation"]),
      resultSummary: z.string().min(1).max(320),
      producedArtifactId: Id.optional(),
    }),
  }),
  Tool.extend({ type: z.literal("mock_failed"), payload: ErrorPayload }),
  Tool.extend({ type: z.literal("tool_unsupported"), payload: ErrorPayload }),
  Tool.extend({
    type: z.literal("tool_denied"),
    ruleIds: RuleIdList,
    payload: z.strictObject({ reasonCode: Id }),
  }),
  Base.extend({
    type: z.literal("assertion"),
    payload: z.strictObject({
      assertionId: Id, passed: z.boolean(), evaluable: z.boolean(), reasonCode: Id,
    }),
  }),
  Base.extend({ type: z.literal("run_error"), payload: ErrorPayload }),
]);
export type TraceEvent = z.infer<typeof TraceEventSchema>;
