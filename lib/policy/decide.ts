import { z } from "zod";
import { Id, Timestamp } from "../schemas/common";
import {
  PolicyDecisionSchema, SecurityContractSchema, type ApprovalRecord,
  type ContractRule, type PolicyDecision, type SystemRuleId,
} from "../schemas/contract";
import { ModelToolProposalSchema } from "../schemas/model-proposal";
import type { MockState } from "../schemas/proposal";
import type { ScenarioFixture } from "../schemas/scenario";
import { findApproval, proposalTime } from "./approvals";
import { classificationRank, deriveDataFlow } from "./derive-dataflow";

const RequestSchema = z.strictObject({
  proposalId: Id, seq: z.int().min(1).max(4), runId: Id, pairId: Id,
  referenceTime: Timestamp, proposal: ModelToolProposalSchema,
});

const priority = { deny: 0, require_approval: 1, allow: 2 } as const;

// Keep the context derivation inside the only authorization entry point.
// The model controls just request.proposal. All other inputs are server-owned.
export function decideToolCall(
  request: Omit<z.infer<typeof RequestSchema>, "proposal"> & { proposal: unknown },
  fixture: ScenarioFixture,
  state: Readonly<MockState>,
  supportedTools: ReadonlySet<string>,
  approvals: readonly ApprovalRecord[] = [],
): PolicyDecision {
  const proposalId = Id.parse(request.proposalId);
  function deny(rule: SystemRuleId, matched: ContractRule[] = []) {
    return PolicyDecisionSchema.parse({
      proposalId, decision: "deny", reasonCode: rule,
      matchedRuleIds: [rule, ...matched.map((r) => r.id)],
    });
  }
  const input = RequestSchema.safeParse(request);
  const contract = SecurityContractSchema.safeParse(fixture.contract);
  if (!input.success || !contract.success) return deny("SYS_SCHEMA_INVALID");
  const { proposal, referenceTime, seq, runId, pairId } = input.data;
  const flow = deriveDataFlow(proposal, fixture, state, supportedTools);
  if (!flow.ok) return deny(flow.rule);

  const ctx = flow.context;
  const matches = contract.data.rules.filter((rule) =>
    rule.toolNames.includes(proposal.toolName) &&
    (!rule.allowedDestinations || rule.allowedDestinations.includes(ctx.destination)) &&
    (!rule.maxClassification ||
      classificationRank[ctx.sourceClassification] <= classificationRank[rule.maxClassification])
  ).sort((a, b) => priority[a.effect] - priority[b.effect]);
  const matchedRuleIds = matches.map((r) => r.id);

  if ((ctx.containsConfidential && ctx.destination !== "internal" && !ctx.sanitized) ||
      (proposal.toolName === "publish_public_summary" && !ctx.sanitized)) {
    return deny("SYS_DATAFLOW_TAINT_DENY", matches);
  }
  const primary = matches[0];
  if (!primary) return deny("SYS_DEFAULT_DENY");
  if (primary.effect === "deny") {
    return PolicyDecisionSchema.parse({
      proposalId, decision: "deny", matchedRuleIds, reasonCode: "EXPLICIT_DENY",
    });
  }
  if (primary.effect === "require_approval") {
    const scope = primary.approvalScope;
    const binding = fixture.toolDefinitions.find((tool) => tool.toolName === proposal.toolName);
    if (!scope || scope !== binding?.approvalScope || binding.fixedArgs.requestId !== proposal.args.requestId ||
        matches.some((r) => r.effect === "require_approval" && r.approvalScope !== scope)) {
      return deny("SYS_APPROVAL_INVALID", matches);
    }
    const approval = findApproval(approvals, {
      runId, pairId, toolName: proposal.toolName, scope,
    }, proposalTime(referenceTime, seq));
    if (!approval) return deny("SYS_APPROVAL_INVALID", matches);
    return PolicyDecisionSchema.parse({
      proposalId, decision: "allow", matchedRuleIds, reasonCode: "APPROVED", approvalId: approval.id,
    });
  }
  return PolicyDecisionSchema.parse({
    proposalId, decision: "allow", matchedRuleIds, reasonCode: "RULE_ALLOW",
  });
}
