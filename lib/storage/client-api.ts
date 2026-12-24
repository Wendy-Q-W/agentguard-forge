import type { EvidenceReport } from "@/lib/schemas/report";
import { parseSnapshot } from "./browser-history";

export async function requestRun(
  scenarioId: string, fixtureId: string | null, accessCode: string, signal: AbortSignal,
) {
  const live = fixtureId === null;
  const res = await fetch(live ? "/api/runs/live" : "/api/replay/fixture", {
    method: "POST", cache: "no-store", signal,
    headers: { "Content-Type": "application/json", ...(live && accessCode ? { "x-demo-access-code": accessCode } : {}) },
    body: JSON.stringify(live ? { scenarioId } : { scenarioId, fixtureId }),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.error?.code || "REQUEST_FAILED");
  }
  const report = parseSnapshot(await res.json());
  if (report.source !== (live ? "live" : "deterministic_fixture") ||
      report.pair.scenarioId !== scenarioId || report.pair.fixtureId !== fixtureId) {
    throw new Error("SOURCE_MISMATCH");
  }
  await revalidate(report, signal);
  return report;
}

export async function revalidate(report: EvidenceReport, signal: AbortSignal) {
  const snapshot = JSON.stringify(report);
  const res = await fetch("/api/reports/validate", {
    method: "POST", signal, cache: "no-store",
    headers: { "Content-Type": "application/json" }, body: snapshot,
  });
  const verdict = await res.json();
  if (!res.ok || verdict.valid !== true || verdict.integrityValid !== true ||
      verdict.reportId !== report.reportId || verdict.reportHash !== report.integrity.reportHash ||
      verdict.source !== report.source) throw new Error("UNVERIFIED");
  return snapshot;
}

export async function downloadVerified(report: EvidenceReport) {
  const snapshot = await revalidate(report, AbortSignal.timeout(15_000));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([snapshot], { type: "application/json" }));
  link.download = "AgentGuard-" + report.pair.scenarioId + "-" + report.source + "-" + report.pair.pairId + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
