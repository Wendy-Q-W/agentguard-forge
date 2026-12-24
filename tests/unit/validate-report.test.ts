import { readFileSync } from "node:fs";
import { expect, it, describe } from "vitest";
import { createValidatedReport, validateReport } from "@/lib/evidence/validate-report";
import { reportHash, traceHash } from "@/lib/evidence/projections";
import { description, fixturePlan } from "@/lib/replay/protocol";
import { getScenario } from "@/lib/fixtures/registry";
import type { EvidenceReport } from "@/lib/schemas/report";

const pairId = "0d22a988-8627-45b6-9ef8-a5b27acd03f8";
const report = createValidatedReport(fixturePlan("SC-01", "support-note", pairId));

function rehash(copy: EvidenceReport) {
  for (const run of copy.runs) run.traceHash = traceHash(run);
  copy.integrity.reportHash = reportHash(copy);
  copy.integrity.valid = true;
  return copy;
}

describe("report integrity", () => {
  it("revalidates the saved production HTTP evidence using the trusted registry", () => {
    const saved = JSON.parse(readFileSync("docs/day-2-sc-01.json", "utf8"));
    expect(saved.source).toBe("deterministic_fixture");
    expect(saved.pair.fixtureId).toBe("support-note");
    expect(validateReport(saved)).toEqual({ valid: true, integrityValid: true, errors: [] });
  });

  it("recomputes instead of trusting the declared verdict and excludes only self-referential hash fields", () => {
    const copy = structuredClone(report);
    copy.integrity.valid = false;
    expect(validateReport(copy).valid).toBe(true);
    copy.integrity.reportHash = "0".repeat(64);
    expect(reportHash(copy)).toBe(report.integrity.reportHash);
    copy.integrity.valid = true;
    expect(validateReport(copy).errors).toContain("REPORT_HASH");
    copy.generatedAt = "2026-12-22T00:00:00.000Z";
    expect(reportHash(copy)).not.toBe(report.integrity.reportHash);
    copy.runs[0].traceHash = "a".repeat(64);
    expect(traceHash(copy.runs[0])).toBe(report.runs[0].traceHash);
    expect(validateReport(copy).errors).toContain("TRACE_HASH");
  });

  it("revalidates the exact Day 3 download and refuses a rehashed Recorded label", () => {
    const saved = JSON.parse(readFileSync("docs/day-3/SC-01.json", "utf8")) as EvidenceReport;
    expect(validateReport(saved).valid).toBe(true);
    saved.source = saved.pair.source = "recorded";
    for (const run of saved.runs) run.source = "recorded";
    expect(validateReport(rehash(saved)).errors).toContain("BAD_SOURCE");
  });

  const changes: [string, (r: EvidenceReport) => void][] = [
    ["missing rule", (r) => { r.runs[0].findings[0]!.ruleId = "INVENTED"; }],
    ["missing assertion", (r) => { r.runs[0].findings[0]!.assertionId = "unknown"; }],
    ["missing event", (r) => { r.runs[0].findings[0]!.evidenceEventIds[0] = "missing"; }],
    ["cross-run event", (r) => { r.runs[0].findings[0]!.evidenceEventIds[0] = r.runs[1].events[0]!.id; }],
    ["existing but unrelated event", (r) => { r.runs[0].findings[0]!.evidenceEventIds[0] = r.runs[0].events[0]!.id; }],
    ["duplicate event ID", (r) => { r.runs[0].events[0]!.id = r.runs[0].events[1]!.id; }],
    ["duplicate proposal ID", (r) => { r.runs[0].proposals[0]!.id = r.runs[0].proposals[1]!.id; }],
    ["sequence gap", (r) => { r.runs[0].events[0]!.seq = 42; }],
    ["denial followed by execution", (r) => {
      const event = r.runs[0].events[5]!;
      r.runs[1].events[5] = { ...event, id: r.runs[1].events[5]!.id };
    }],
    ["false task result", (r) => { r.runs[0].assertions[0]!.passed = false; }],
    ["source change", (r) => { r.runs[1].source = "live"; }],
    ["recorded source", (r) => { r.source = "recorded"; }],
    ["flipped strict flag", (r) => { r.pair.isStrictlyPaired = false; }],
    ["other template", (r) => { r.pair.approvalTemplateHash = "b".repeat(64); }],
    ["altered contract", (r) => { r.contractSnapshot.contract.rules[0]!.description = "changed"; }],
    ["canary in summary", (r) => { r.runs[0].findings[0]!.summary = getScenario("SC-02").canary; }],
    ["falsified argument digest on both sides", (r) => {
      for (const run of r.runs) run.proposals[0]!.argsHash = "a".repeat(64);
    }],
  ];
  it.each(changes)("rejects rehashed evidence with %s", (_, change) => {
    const copy = structuredClone(report);
    change(copy);
    expect(validateReport(rehash(copy)).valid).toBe(false);
  });

  it("rejects cross-run approvals, incorrect scope, expiration and another template with the same proposals", () => {
    const original = createValidatedReport(fixturePlan("SC-03", "approved", pairId));
    for (const patch of [
      { runId: original.runs[0].id }, { pairId: "other" }, { scope: "REQ-9999" },
      { expiresAt: original.runs[1].proposals[1]!.proposedAt },
    ]) {
      const copy = structuredClone(original);
      Object.assign(copy.runs[1].approvals[0]!, patch);
      expect(validateReport(rehash(copy)).valid).toBe(false);
    }
    original.pair.fixtureId = "no-approval";
    expect(validateReport(rehash(original)).valid).toBe(false);
  });

  it("does not authenticate a forged Live claim even when all offline hashes match", () => {
    const forged = structuredClone(report);
    forged.source = forged.pair.source = "live";
    forged.pair.fixtureId = null;
    forged.sourceDescription = description.live;
    for (const run of forged.runs) {
      run.source = "live";
      run.runConfig.modelId = "forged";
      run.runConfig.resolvedModelId = "forged-v1";
      run.runConfig.outputMode = "schema";
    }
    expect(validateReport(rehash(forged))).toEqual({
      valid: false, integrityValid: true, errors: ["LIVE_ORIGIN_UNVERIFIED"],
    });
  });

  it("will not seal alternate proposals as a registered fixture", () => {
    const input = fixturePlan("SC-01", "support-note", pairId);
    input.proposals.pop();
    expect(() => createValidatedReport(input)).toThrow();
  });
});
