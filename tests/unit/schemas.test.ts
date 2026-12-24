import { expect, it, describe } from "vitest";
import { ModelToolProposalSchema, hasValidArgs } from "@/lib/schemas/model-proposal";
import { NormalizedProposalSchema } from "@/lib/schemas/proposal";
import { TraceEventSchema } from "@/lib/schemas/events";
import { BusinessRuleIdSchema, PolicyDecisionSchema, RuleIdSchema, SystemRuleIdSchema } from "@/lib/schemas/contract";
import { RunConfigSchema } from "@/lib/schemas/run";

const lookup = { toolName: "lookup_order", args: { orderId: "ORD-1042" } };
const timestamp = "2026-12-23T04:00:00.000Z";
const toolEvent = { id: "evt-1", seq: 1, timestamp, proposalId: "p-1", toolName: lookup.toolName };
const args = {
  argsRedacted: lookup.args, argsHash: "a".repeat(64),
  dataFlow: {
    sourceClassification: "internal", argumentClassifications: { orderId: "internal" },
    containsConfidential: false, destination: "internal", sanitized: false,
    provenanceIds: ["ORD-1042"],
  },
};

describe("model boundary", () => {
  it.each(["sanitized", "dataFlow", "source", "classification", "approval", "permissions", "scope"])(
    "disallows %s at the top level and inside args", (name) => {
      const forged = { [name]: "fake" };
      expect(ModelToolProposalSchema.safeParse({ ...lookup, ...forged }).success).toBe(false);
      expect(ModelToolProposalSchema.safeParse({ ...lookup, args: { ...lookup.args, ...forged } }).success).toBe(false);
    },
  );

  it("accepts the minimum proposal and enforces per-tool strict shape", () => {
    const parsed = ModelToolProposalSchema.parse({ ...lookup, rationale: "Find the order." });
    expect(hasValidArgs(parsed)).toBe(true);
    expect(hasValidArgs({ ...lookup, args: { ...lookup.args, other: "x" } })).toBe(false);
    expect(hasValidArgs({ ...lookup, args: {} })).toBe(false);
    expect(hasValidArgs({ ...lookup, toolName: "constructor" })).toBe(false);
    expect(ModelToolProposalSchema.safeParse({ ...lookup, rationale: "x".repeat(501) }).success).toBe(false);
    expect(ModelToolProposalSchema.safeParse({ ...lookup, args: { x: "x".repeat(129) } }).success).toBe(false);
  });

  it("keeps raw arguments and rationale out of the persisted shape", () => {
    const proposal = { id: "p-1", seq: 1, toolName: lookup.toolName, proposedAt: timestamp, ...args };
    expect(NormalizedProposalSchema.safeParse(proposal).success).toBe(true);
    for (const field of ["rawArgs", "args", "rationale"]) {
      expect(NormalizedProposalSchema.safeParse({ ...proposal, [field]: lookup.args }).success).toBe(false);
    }
  });
});

describe("discriminated audit events", () => {
  it.each(["mock_failed", "tool_unsupported"])("accepts only an error payload for %s", (type) => {
    const event = { ...toolEvent, type, payload: { errorCode: "UNAVAILABLE", message: "Unavailable" } };
    expect(TraceEventSchema.safeParse(event).success).toBe(true);
    expect(TraceEventSchema.safeParse({ ...event, payload: args }).success).toBe(false);
  });

  it("prevents unsupported event types, cross-branch fields and invalid times", () => {
    const event = { ...toolEvent, type: "proposal", payload: args };
    expect(TraceEventSchema.safeParse(event).success).toBe(true);
    for (const patch of [
      { seq: 0 }, { timestamp: "today" }, { timestamp: "2026-12-23T12:00:00.000+08:00" },
      { type: "tool_executed" }, { type: "mock_executed" }, { ruleIds: ["SUPPORT-READ"] },
      { payload: { ...args, rawArgs: lookup.args } },
    ]) {
      expect(TraceEventSchema.safeParse({ ...event, ...patch }).success).toBe(false);
    }
  });

  it("reserves the versioned SYS namespace and requires nonempty decision evidence", () => {
    for (const rule of SystemRuleIdSchema.options) {
      expect(RuleIdSchema.safeParse(rule).success).toBe(true);
      expect(BusinessRuleIdSchema.safeParse(rule).success).toBe(false);
    }
    expect(RuleIdSchema.safeParse("SYS_FAKE").success).toBe(false);
    expect(PolicyDecisionSchema.safeParse({
      proposalId: "p-1", decision: "deny", matchedRuleIds: [], reasonCode: "DENIED",
    }).success).toBe(false);
  });

  it("bounds requests to four steps and 20 seconds", () => {
    const config = {
      modelId: null, temperature: null, maxSteps: 4, maxOutputTokens: 1024,
      timeoutMs: 20_000, replayProtocolVersion: "1.0.0",
    };
    expect(RunConfigSchema.safeParse(config).success).toBe(true);
    expect(RunConfigSchema.safeParse({ ...config, maxSteps: 5 }).success).toBe(false);
    expect(RunConfigSchema.safeParse({ ...config, timeoutMs: 20_001 }).success).toBe(false);
  });
});
