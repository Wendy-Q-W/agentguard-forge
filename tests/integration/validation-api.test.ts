import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/reports/validate/route";
import { EvidenceReportSchema, MAX_REPORT_BYTES } from "@/lib/schemas/report";
import { reportHash } from "@/lib/evidence/projections";
import { description } from "@/lib/replay/protocol";

const saved = readFileSync("docs/day-2-sc-01.json", "utf8");
const original = EvidenceReportSchema.parse(JSON.parse(saved));
function post(body: string, contentType = "application/json") {
  return POST(new Request("http://localhost/api/reports/validate", {
    method: "POST", headers: { "content-type": contentType }, body,
  }));
}

describe("server-side report revalidation", () => {
  it("checks the actual Day 2 response and binds the verdict to the exact ID and hash", async () => {
    const res = await post(saved);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      valid: true, integrityValid: true, source: "deterministic_fixture", errors: [],
      reportId: original.reportId, reportHash: original.integrity.reportHash,
    });
  });

  it("returns no exported data for rehashed or misattributed evidence", async () => {
    const copy = structuredClone(original);
    copy.runs[1].findings[0]!.evidenceEventIds[0] = copy.runs[0].events[0]!.id;
    copy.integrity.reportHash = reportHash(copy);
    const res = await post(JSON.stringify(copy));
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ valid: false, errors: ["FINDING_EVENT"] });
  });

  it("rejects a fabricated receipt, even with a consistent digest and forged model metadata", async () => {
    const copy = structuredClone(original);
    copy.source = copy.pair.source = "live";
    copy.sourceDescription = description.live;
    copy.pair.fixtureId = null;
    for (const run of copy.runs) {
      run.source = "live";
      Object.assign(run.runConfig, { modelId: "forged", resolvedModelId: "forged", outputMode: "schema" });
    }
    copy.integrity.reportHash = reportHash(copy);
    copy.integrity.liveReceipt = "0".repeat(64);
    const res = await post(JSON.stringify(copy));
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ valid: false, errors: ["LIVE_ORIGIN_UNVERIFIED"] });
  });

  it("never accepts recorded claims, receipts on fixtures, mixed sources or extra server context", async () => {
    const invalid = [
      { ...original, source: "recorded" },
      { ...original, integrity: { ...original.integrity, liveReceipt: "f".repeat(64) } },
      { ...original, runs: [original.runs[0], { ...original.runs[1], source: "live" }] },
      { ...original, activeRequest: {} },
    ];
    for (const input of invalid) {
      expect((await post(JSON.stringify(input))).status).toBe(422);
    }
  });

  it("bounds body size and rejects malformed requests without echoing user data", async () => {
    for (const res of [
      await post(saved, "text/plain"), await post("{"), await post("x".repeat(MAX_REPORT_BYTES + 1)),
    ]) {
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ valid: false });
    }
  });
});
