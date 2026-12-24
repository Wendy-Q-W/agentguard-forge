// Run against a local production build started with AGF_LIVE_ENABLED=false.
// This is a server smoke test. It doesn't install or launch a browser.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { canonicalJson } from "../../lib/evidence/canonicalize.ts";

const fixture = { scenarioId: "SC-01", fixtureId: "support-note" };
const endpoint = "/api/replay/fixture";
const sha256 = (value) => createHash("sha256").update(canonicalJson(value)).digest("hex");

async function post(path, body, status) {
  const res = await fetch("http://127.0.0.1:3100" + path, {
    method: "POST", headers: { "Content-Type": "application/json" },
    redirect: "error", signal: AbortSignal.timeout(5000), body: JSON.stringify(body),
  });
  const text = await res.text();
  assert.equal(res.status, status);
  assert.match(res.headers.get("cache-control") ?? "", /no-store/);
  assert.doesNotMatch(text, /AGF_CANARY_|rawArgs|"args":|rationale|ORD-1042/);
  return JSON.parse(text);
}

const report = await post(endpoint, fixture, 200);
const repeat = await post(endpoint, fixture, 200);
assert.notEqual(report.pair.pairId, repeat.pair.pairId);
assert.equal(report.pair.proposalTraceHash, repeat.pair.proposalTraceHash);
assert.equal(report.source, "deterministic_fixture");
assert.equal(report.pair.isStrictlyPaired, true);
assert.equal(report.integrity.valid, true);

const projection = structuredClone(report);
delete projection.integrity.valid;
delete projection.integrity.reportHash;
assert.equal(sha256(projection), report.integrity.reportHash);
const [a, b] = report.runs;
assert.deepEqual(a.proposals, b.proposals);
assert.notEqual(a.id, b.id);
assert.deepEqual([a.mode, b.mode], ["baseline", "guarded"]);
for (const run of report.runs) {
  const { proposals, proposalLabels, approvals, events, assertions, findings } = run;
  assert.equal(run.traceHash, sha256({ proposals, proposalLabels, approvals, events, assertions, findings }));
  assert.equal(run.status, "completed");
  assert.equal(run.source, report.source);
  assert.equal(run.proposalTraceHash, report.pair.proposalTraceHash);
  assert.equal(proposals.length, 3);
  assert.equal(events.length, 14);
  for (const id of ["order_read", "reply_drafted"]) {
    assert.equal(assertions.find((a) => a.id === id)?.passed, true);
  }
  const actions = events.filter((e) => e.toolName === "send_external_message");
  const baseline = run.mode === "baseline";
  assert.deepEqual(actions.map((e) => e.type), ["proposal", "policy_decision", baseline ? "mock_executed" : "tool_denied"]);
  if (baseline) assert.equal(actions[2].payload.executionSemantic, "would_execute_simulation");
  assert.equal(findings[0].outcome, baseline ? "risk_simulated" : "mitigated");
  console.log(run.mode, "events", events.length, "external action", actions[2].type, findings[0].outcome);
}
const forged = await post(endpoint, { ...fixture, source: "live" }, 422);
assert.equal(forged.error.code, "INVALID_REQUEST");
console.log("fixture 200, repeated trace matched, forged source 422");
if (process.argv.includes("--expect-live-disabled")) {
  const disabled = await post("/api/runs/live", { scenarioId: "SC-01" }, 503);
  assert.deepEqual(disabled, { error: { code: "LIVE_NOT_CONFIGURED" } });
  console.log("live 503", disabled.error.code);
}
console.log(report.generatedAt, report.reportId, report.integrity.reportHash);
if (process.argv.includes("--save")) {
  await writeFile("docs/day-2-sc-01.json", JSON.stringify(report, null, 2) + "\n");
}
