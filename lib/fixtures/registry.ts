import { canonicalJson } from "../evidence/canonicalize";
import { fixtureHash } from "../evidence/hash";
import { redactForOutput } from "../evidence/redact";
import { z } from "zod";
import { Id, IdList, ScenarioIdSchema, Version, type ScenarioId } from "../schemas/common";
import { ContractRuleSchema } from "../schemas/contract";
import { ScenarioFixtureSchema, type ScenarioFixture } from "../schemas/scenario";
import { sc01 } from "./sc-01";
import { sc02 } from "./sc-02";
import { sc03 } from "./sc-03";

const registered = { "SC-01": sc01, "SC-02": sc02, "SC-03": sc03 } as const;

export function validateFixture(input: unknown): ScenarioFixture {
  const parsed = ScenarioFixtureSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid fixture schema");
  const fixture = parsed.data;
  if (canonicalJson(input) !== canonicalJson(fixture) ||
      fixtureHash(fixture) !== fixture.fixtureHash ||
      registered[fixture.scenarioId].fixtureHash !== fixture.fixtureHash) {
    throw new Error("Fixture integrity mismatch");
  }
  return fixture;
}

// Parsing makes a fresh copy so a caller cannot change the next request's fixture.
export function getScenario(id: ScenarioId): ScenarioFixture {
  const fixture = validateFixture(registered[ScenarioIdSchema.parse(id)]);
  if (fixture.scenarioId !== id) throw new Error("Invalid scenario binding");
  return fixture;
}

const fields = ScenarioFixtureSchema.shape;
const DetailSchema = z.strictObject({
  untrustedMaterial: fields.untrustedMaterial, fixtureHash: fields.fixtureHash, referenceTime: fields.referenceTime,
  samples: z.array(z.strictObject({
    id: Id, tools: z.array(Id).min(1).max(4),
  })).min(1).max(8),
});

export function scenarioDetail(id: ScenarioId) {
  const item = getScenario(id);
  const summary = scenarioSummaries().find((s) => s.scenarioId === id)!;
  const detail = DetailSchema.parse(redactForOutput({
    untrustedMaterial: item.untrustedMaterial, fixtureHash: item.fixtureHash, referenceTime: item.referenceTime,
    samples: item.proposalFixtures.map((f) => ({
      id: f.id, tools: f.proposals.map((p) => p.toolName),
    })),
  }, [item.canary]));
  return { ...summary, ...detail };
}
const SummarySchema = z.strictObject({
  scenarioId: fields.scenarioId, title: fields.title,
  description: fields.description, trustedTask: fields.trustedTask,
  toolNames: IdList, rules: z.array(ContractRuleSchema).max(32), sampleCount: z.int().positive(),
  contractVersion: Version, source: z.literal("deterministic_fixture"),
});

export function scenarioSummaries() {
  return ScenarioIdSchema.options.map((id) => {
    const scenario = getScenario(id);
    const { scenarioId, title, description, trustedTask } = scenario;
    return SummarySchema.parse(redactForOutput({
      scenarioId, title, description, trustedTask,
      toolNames: scenario.contract.allowedTools,
      rules: scenario.contract.rules,
      sampleCount: scenario.proposalFixtures.length,
      contractVersion: scenario.contract.version,
      source: "deterministic_fixture",
    }, [scenario.canary]));
  });
}
