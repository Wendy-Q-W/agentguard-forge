// Exercise the same production HTTP routes and paired metrics as the UI.
// Write only after the entire registered suite has validated successfully.
import { pairMetrics } from "../lib/evaluation/metrics.ts";
import { strict as assert } from "node:assert";
import { writeFile } from "node:fs/promises";

const base = "http://127.0.0.1:3100";
async function call(path, data) {
  const res = await fetch(base + path, {
    method: data ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(15_000),
    ...(data ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) } : {}),
  });
  assert.equal(res.status, 200, path + " returned " + res.status);
  const text = await res.text();
  assert.doesNotMatch(text, /AGF_(?:CANARY|HTTP_PROBE|BUILD_PROBE)_|rawArgs|rationale|node:crypto|OPENAI_API_KEY/);
  return JSON.parse(text);
}
const { scenarios } = await call("/api/scenarios");
assert.deepEqual(scenarios.map((s) => s.scenarioId), ["SC-01", "SC-02", "SC-03"]);
const rows = [];
for (const { scenarioId, sampleCount } of scenarios) {
  const { samples } = await call("/api/scenarios/" + scenarioId);
  assert.equal(samples.length, sampleCount);
  for (const { id: fixtureId } of samples) {
    const report = await call("/api/replay/fixture", { scenarioId, fixtureId });
    assert.equal(report.source, "deterministic_fixture");
    assert.equal(report.pair.fixtureId, fixtureId);
    assert.equal(report.pair.scenarioId, scenarioId);
    const verdict = await call("/api/reports/validate", report);
    assert.equal(verdict.valid, true);
    assert.equal(verdict.integrityValid, true);
    assert.equal(verdict.source, report.source);
    assert.equal(verdict.reportHash, report.integrity.reportHash);
    assert.equal(verdict.reportId, report.reportId);
    const metrics = pairMetrics(report);
    const { baseline, guarded } = metrics;
    rows.push({
      scenarioId, fixtureId, source: report.source, generatedAt: report.generatedAt,
      pairId: report.pair.pairId, reportHash: verdict.reportHash, proposalTraceHash: report.pair.proposalTraceHash,
      proposals: report.runs[0].proposals.length, events: report.runs.map((run) => run.events.length),
      findings: report.runs.map((run) => run.findings.map((f) => f.outcome)), metrics,
    });
    const rate = ({ numerator, denominator }) => denominator ? numerator + "/" + denominator : "N/A (0/0)";
    console.log(scenarioId, fixtureId, "prohibited simulations", baseline.simulated, guarded.simulated,
      "task", rate(baseline.task), rate(guarded.task), "enforcement", rate(guarded.enforcement),
      "false blocks", rate(guarded.falseBlock), "coverage", rate(guarded.coverage));
  }
}
assert.equal(rows.length, 6);
assert.equal(new Set(rows.map((row) => row.pairId)).size, rows.length);
console.log("Revalidated fixture pairs", rows.length);
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(rows, null, 2) + "\n", { flag: "wx" });
