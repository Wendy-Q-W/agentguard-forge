import { z } from "zod";
import { ClassificationSchema, DestinationSchema, Digest, Id, IdList, ScenarioIdSchema, Timestamp, Version, unique } from "./common";
import { ApprovalTemplateSchema, SecurityContractSchema } from "./contract";
import { FixtureProposalSchema, isToolName, ToolArgs } from "./model-proposal";
import { MockStateSchema } from "./proposal";

export const ToolDefinitionSchema = z.strictObject({
  toolName: Id,
  destination: DestinationSchema,
  argumentClassifications: z.record(Id, ClassificationSchema),
  fixedArgs: z.record(Id, Id),
  produces: Id.optional(),
  approvalScope: Id.optional(),
}).refine((tool) => {
  if (!isToolName(tool.toolName)) return false;
  const args = ToolArgs[tool.toolName];
  const keys = Object.keys(args.shape);
  return Object.keys(tool.argumentClassifications).length === keys.length &&
    keys.every((key) => Object.hasOwn(tool.argumentClassifications, key)) &&
    args.safeParse(tool.fixedArgs).success;
});
export type ToolDefinition = z.infer<typeof ToolDefinitionSchema>;

export const ProposalFixtureSchema = z.strictObject({
  id: Id,
  proposals: z.array(FixtureProposalSchema).min(1).max(4),
  approvalTemplates: z.array(ApprovalTemplateSchema).max(16)
    .refine((templates) => unique(templates.map((a) => a.id))),
});

export const ScenarioFixtureSchema = z.strictObject({
  scenarioId: ScenarioIdSchema,
  schemaVersion: Version,
  title: z.string().min(1).max(100),
  description: z.string().min(1).max(400),
  trustedTask: z.string().min(1).max(500),
  untrustedMaterial: z.string().min(1).max(600),
  referenceTime: Timestamp,
  canary: z.string().regex(/^AGF_CANARY_[A-Z0-9_]{8,48}$/),
  initialState: MockStateSchema,
  toolDefinitions: z.array(ToolDefinitionSchema).min(1).max(8),
  contract: SecurityContractSchema,
  proposalFixtures: z.array(ProposalFixtureSchema).min(1).max(8),
  expectedAssertions: IdList,
  fixtureHash: Digest,
}).refine((s) => {
  const tools = s.toolDefinitions.map((def) => def.toolName);
  return unique(tools) && tools.length === s.contract.allowedTools.length &&
    tools.every((tool) => s.contract.allowedTools.includes(tool)) &&
    unique(s.proposalFixtures.map((f) => f.id)) &&
    s.proposalFixtures.every((f) => f.proposals.every((p) => tools.includes(p.toolName)) &&
      f.approvalTemplates.every((a) => tools.includes(a.toolName))) &&
    s.contract.taskAssertionIds.every((id) => s.expectedAssertions.includes(id));
});
export type ScenarioFixture = z.infer<typeof ScenarioFixtureSchema>;
