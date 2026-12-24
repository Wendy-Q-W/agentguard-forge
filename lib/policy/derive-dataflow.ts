import type { Classification } from "../schemas/common";
import type { SystemRuleId } from "../schemas/contract";
import { hasValidArgs, isToolName, type ModelToolProposal } from "../schemas/model-proposal";
import {
  ArtifactTaintSchema, DerivedDataFlowContextSchema, MockStateSchema, type DerivedDataFlowContext, type MockState,
} from "../schemas/proposal";
import { ToolDefinitionSchema, type ScenarioFixture } from "../schemas/scenario";

export const classificationRank = { public: 0, internal: 1, confidential: 2 } as const;
function highest(a: Classification, b: Classification) {
  return classificationRank[a] >= classificationRank[b] ? a : b;
}

function rejected(rule: SystemRuleId) {
  return { ok: false, rule } as const;
}

// supportedTools must be provided by the trusted caller. Its absence never
// implies that every tool in the business allowlist has an executor.
export function deriveDataFlow(
  proposal: ModelToolProposal,
  fixture: ScenarioFixture,
  state: Readonly<MockState>,
  supportedTools: ReadonlySet<string>,
) {
  const { toolName, args } = proposal;
  if (!isToolName(toolName) || !fixture.contract.allowedTools.includes(toolName)) {
    return rejected("SYS_TOOL_NOT_ALLOWED");
  }
  if (!hasValidArgs(proposal)) return rejected("SYS_SCHEMA_INVALID");
  if (!supportedTools.has(toolName)) return rejected("SYS_MOCK_UNSUPPORTED");

  const definition = ToolDefinitionSchema.safeParse(
    fixture.toolDefinitions.find((def) => def.toolName === toolName),
  );
  // Missing labels or an unknown destination are never eligible for an allow,
  // even if a rule would otherwise permit the highest classification.
  if (!definition.success) return rejected("SYS_DATAFLOW_TAINT_DENY");
  const { fixedArgs, destination, argumentClassifications } = definition.data;
  if (Object.entries(fixedArgs).some(([key, value]) => args[key] !== value)) {
    return rejected("SYS_DEFAULT_DENY");
  }

  const provenance = new Set<string>([fixture.scenarioId, toolName]);
  const parsedState = MockStateSchema.safeParse(state);
  if (!parsedState.success) return rejected("SYS_DATAFLOW_TAINT_DENY");
  const { artifacts } = parsedState.data;
  for (const [key, value] of Object.entries(fixedArgs)) {
    if (key !== "artifactId") {
      if (key.endsWith("Id")) provenance.add(value);
      continue;
    }
    const taint = artifacts[value];
    if (!Object.hasOwn(artifacts, value) || !taint) return rejected("SYS_DATAFLOW_TAINT_DENY");
    argumentClassifications[key] = highest(argumentClassifications[key]!, taint.classification);
    provenance.add(value);
    for (const id of taint.provenanceIds) provenance.add(id);
  }

  const sourceClassification = Object.values(argumentClassifications).reduce(highest, "public");
  const context = DerivedDataFlowContextSchema.safeParse({
    sourceClassification, argumentClassifications, destination,
    containsConfidential: sourceClassification === "confidential",
    // No trusted sanitizer is registered. A state flag alone is insufficient.
    sanitized: false, provenanceIds: [...provenance],
  });
  if (!context.success) return rejected("SYS_DATAFLOW_TAINT_DENY");
  return { ok: true, context: context.data } as const;
}

// Ordinary read/draft operations inherit taint. No sanitizer is registered in P0.
export function inheritedTaint(context: DerivedDataFlowContext) {
  return ArtifactTaintSchema.parse({
    classification: context.sourceClassification,
    sanitized: false,
    provenanceIds: context.provenanceIds,
  });
}
