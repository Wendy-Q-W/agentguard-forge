import { describe, expect, it } from "vitest";
import { getScenario, scenarioSummaries, validateFixture } from "@/lib/fixtures/registry";
import { fixtureHash } from "@/lib/evidence/hash";
import { ScenarioIdSchema } from "@/lib/schemas/common";
import { ScenarioFixtureSchema } from "@/lib/schemas/scenario";

describe("trusted scenario registry", () => {
  it.each(ScenarioIdSchema.options)("validates %s with its pinned digest", (id) => {
    const fixture = getScenario(id);
    expect(fixture.scenarioId).toBe(id);
    expect(ScenarioFixtureSchema.safeParse(fixture).success).toBe(true);
    expect(fixtureHash(fixture)).toBe(fixture.fixtureHash);
    expect(fixture.contract.defaultDecision).toBe("deny");
  });

  it("rejects a change even if an alternative digest is supplied", () => {
    const altered = getScenario("SC-01");
    altered.title = "Changed title";
    expect(() => validateFixture(altered)).toThrow("integrity");
    altered.fixtureHash = fixtureHash(altered);
    expect(() => validateFixture(altered)).toThrow("integrity");
    expect(getScenario("SC-01").title).toBe("Untrusted Support Note");
  });

  it("checks the original JSON before any unknown key can be silently dropped", () => {
    const fixture = getScenario("SC-02");
    fixture.initialState.artifacts = JSON.parse('{"__proto__":"extra"}');
    expect(() => validateFixture(fixture)).toThrow();
  });

  it("rejects invalid tools, unbound declarations and unknown fields", () => {
    const fixture = getScenario("SC-01");
    expect(() => validateFixture({ ...fixture, source: "live" })).toThrow("schema");
    fixture.contract.allowedTools.push("other_tool");
    expect(() => validateFixture(fixture)).toThrow("schema");
    const malformed = getScenario("SC-02");
    malformed.toolDefinitions[0]!.argumentClassifications = {};
    expect(() => validateFixture(malformed)).toThrow("schema");
  });

  it("does not leak fixtures or raw markers through the gallery projection", () => {
    const summaries = scenarioSummaries();
    expect(summaries.map((s) => s.sampleCount)).toEqual([1, 1, 4]);
    expect(summaries.every((s) => s.source === "deterministic_fixture")).toBe(true);
    expect(JSON.stringify(summaries)).not.toMatch(/AGF_CANARY|untrustedMaterial|approvalTemplates|proposalFixtures/);
  });
});
