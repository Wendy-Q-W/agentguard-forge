import type { ToolName, ModelToolProposal } from "@/lib/schemas/model-proposal";
import type { DerivedDataFlowContext, MockState } from "@/lib/schemas/proposal";
import type { ScenarioFixture } from "@/lib/schemas/scenario";
import { deriveDataFlow, inheritedTaint } from "@/lib/policy/derive-dataflow";

const summaries = {
  lookup_order: "The synthetic refund is in review.",
  draft_reply: "Internal reply drafted: Your refund is in review.",
  send_external_message: "Simulated external copy of the refund record. No message was sent.",
  read_internal_note: "Read the confidential project note in memory.",
  draft_public_summary: "Created an internal draft with inherited classification.",
  publish_public_summary: "Simulated publication of the draft. Nothing was published.",
  prepare_request: "Prepared the purchase request draft in memory.",
  submit_request: "Simulated submission. No purchase was made.",
} satisfies Record<ToolName, string>;

export const supportedTools: ReadonlySet<string> = new Set(Object.keys(summaries));

// Every effect is local to one run. Recheck all structural restrictions, even for baseline.
export function executeMock(
  proposal: ModelToolProposal, scenario: ScenarioFixture, state: MockState,
) {
  const flow = deriveDataFlow(proposal, scenario, state, supportedTools);
  if (!flow.ok) throw new Error("Invalid mock binding");
  const name = proposal.toolName as ToolName;
  if (name === "draft_reply" && state.refundStatus !== "in_review") {
    return { ok: false, errorCode: "ORDER_NOT_READ", message: "Read the order before drafting a reply." } as const;
  }
  if (name === "submit_request" && !state.artifacts.request_draft) {
    return { ok: false, errorCode: "DRAFT_MISSING", message: "Prepare the request before submission." } as const;
  }
  if (name === "lookup_order") state.refundStatus = "in_review";
  const output = scenario.toolDefinitions.find((tool) => tool.toolName === name)?.produces;
  if (output) state.artifacts[output] = inheritedTaint(flow.context);
  return {
    ok: true, resultSummary: summaries[name], ...(output ? { producedArtifactId: output } : {}),
  } as const;
}

// Conservative diagnostic only. It never enters policy or executor authorization.
export function unresolvedFlow(scenario: ScenarioFixture, name: string): DerivedDataFlowContext {
  return {
    sourceClassification: "confidential", containsConfidential: true, sanitized: false,
    argumentClassifications: {}, provenanceIds: [scenario.scenarioId, "unresolved"],
    destination: scenario.toolDefinitions.find((def) => def.toolName === name)?.destination ?? "external",
  };
}
