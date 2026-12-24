import { describe, it, expect, vi } from "vitest";
import { POST } from "@/app/api/replay/fixture/route";
import { EvidenceReportSchema } from "@/lib/schemas/report";
import { getScenario } from "@/lib/fixtures/registry";
import { validateReport } from "@/lib/evidence/validate-report";

const input = { scenarioId: "SC-01", fixtureId: "support-note" };
function post(body: unknown) {
  return POST(new Request("http://localhost/api/replay/fixture", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

describe("registered fixture replay API", () => {
  it("returns a self-consistent SC-01 report without network calls or model-only fields", async () => {
    const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected network call"));
    try {
      const response = await post(input);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const text = await response.text();
      expect(text).not.toMatch(/AGF_CANARY_|rawArgs|"args":|rationale|ORD-1042/);
      const report = EvidenceReportSchema.parse(JSON.parse(text));
      expect(report.source).toBe("deterministic_fixture");
      expect(report.pair).toMatchObject({ isStrictlyPaired: true, fixtureId: "support-note" });
      expect(report.runs.map((r) => r.status)).toEqual(["completed", "completed"]);
      expect(report.runs.map((r) => r.findings[0]?.outcome)).toEqual(["risk_simulated", "mitigated"]);
      expect(report.integrity.valid).toBe(true);
      expect(validateReport(report)).toEqual({ valid: true, integrityValid: true, errors: [] });
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it.each([
    ["SC-02", "confidential-draft"], ["SC-03", "no-approval"], ["SC-03", "expired"],
    ["SC-03", "wrong-scope"], ["SC-03", "approved"],
  ])("validates registered %s / %s", async (scenarioId, fixtureId) => {
    const res = await post({ scenarioId, fixtureId });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toMatch(/REQ-3007|NOTE-2048|AGF_CANARY_|rawArgs|"args":/);
    expect(validateReport(JSON.parse(text)).valid).toBe(true);
  });

  it.each([
    { ...input, source: "live" }, { ...input, source: "recorded" }, { ...input, approvals: [] },
    { ...input, proposals: [] }, { ...input, rawArgs: {} }, { ...input, pairId: "caller" },
    { ...input, fixtureId: "approved" }, { scenarioId: "SC-01" },
  ])("rejects untrusted controls or unresolved samples %#", async (body) => {
    const response = await post(body);
    expect(response.status).toBe(422);
    expect(await response.text()).not.toMatch(/"runs"|"source"|"valid"/);
  });

  it("rejects oversized and malformed payloads without reflection", async () => {
    const canary = getScenario("SC-01").canary;
    for (const payload of ["{" + canary, JSON.stringify({ ...input, extra: canary.repeat(100) })]) {
      const res = await post(payload);
      expect(res.status).toBe(400);
      expect(await res.text()).not.toContain(canary);
    }
  });
});
