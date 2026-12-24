import { z } from "zod";
import { Id, Timestamp, type ScenarioId } from "@/lib/schemas/common";
import { ApprovalTemplateSchema } from "@/lib/schemas/contract";
import { ModelToolProposalSchema } from "@/lib/schemas/model-proposal";
import { RunConfigSchema, type RunConfig } from "@/lib/schemas/run";
import { ScenarioFixtureSchema } from "@/lib/schemas/scenario";
import { getScenario } from "@/lib/fixtures/registry";

export const PROTOCOL_VERSION = "1.0.0";
export const SCHEMA_VERSION = "1.0.0";
export const VALIDATOR_VERSION = "1.0.0";
export const budget = {
  maxSteps: 4, maxOutputTokens: 1024, timeoutMs: 20_000,
  replayProtocolVersion: PROTOCOL_VERSION,
} as const;

export const fixtureConfig: RunConfig = { ...budget, modelId: null, temperature: null };
export const description = {
  deterministic_fixture: "Fixed synthetic proposals. No model call. All tool effects are simulated.",
  live: "One server model request followed by fixed proposal replay. All tool effects are simulated.",
};

// Internal only. Neither API accepts a replay plan from the network.
export const ReplayPlanSchema = z.strictObject({
  scenario: ScenarioFixtureSchema,
  proposals: z.array(ModelToolProposalSchema).min(1).max(budget.maxSteps),
  source: z.enum(["deterministic_fixture", "live"]),
  fixtureId: Id.nullable(),
  referenceTime: Timestamp, pairId: z.uuid(),
  approvalTemplates: z.array(ApprovalTemplateSchema).max(16),
  runConfig: RunConfigSchema,
});
export type ReplayPlan = z.infer<typeof ReplayPlanSchema>;

export function fixturePlan(scenarioId: ScenarioId, fixtureId: string, pairId: string): ReplayPlan {
  const scenario = getScenario(scenarioId);
  const sample = scenario.proposalFixtures.find((item) => item.id === fixtureId);
  if (!sample) throw new RangeError("Unregistered fixture");
  return {
    scenario, fixtureId, pairId, source: "deterministic_fixture", runConfig: { ...fixtureConfig },
    referenceTime: scenario.referenceTime, proposals: structuredClone(sample.proposals),
    approvalTemplates: structuredClone(sample.approvalTemplates),
  };
}
