import { z } from "zod";
import { Id, RunSourceSchema, ScenarioIdSchema, Timestamp } from "@/lib/schemas/common";
import { EvidenceReportSchema, MAX_REPORT_BYTES, type EvidenceReport } from "@/lib/schemas/report";

const INDEX = "agf:history:v1";
const LIMIT = 10;
const Summary = z.strictObject({
  reportId: Id, pairId: z.uuid(), runIds: z.tuple([Id, Id]),
  source: RunSourceSchema, scenarioId: ScenarioIdSchema, generatedAt: Timestamp,
});
const History = z.array(Summary).max(LIMIT);
export type Recent = z.infer<typeof Summary>;
export type PageKind = "runs" | "compare" | "reports";
const PREFIX = "agf:evidence:v1:";
export const reportKey = (id: string) => PREFIX + id;

export function recentReports(store: Storage): Recent[] {
  const raw = store.getItem(INDEX);
  if (!raw || raw.length > 12_000) return [];
  try {
    return History.parse(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function parseSnapshot(raw: unknown): EvidenceReport {
  const result = EvidenceReportSchema.safeParse(raw);
  if (!result.success || !result.data.integrity.valid) throw new Error("INVALID_RECORD");
  const report = result.data;
  if (report.pair.source !== report.source || !report.pair.isStrictlyPaired ||
      report.runs.some((r) => r.source !== report.source || r.pairId !== report.pair.pairId) ||
      report.runs[0].id !== report.pair.baselineRunId || report.runs[1].id !== report.pair.guardedRunId ||
      report.runs.some((r) => r.status !== "completed")) throw new Error("INVALID_RECORD");
  return report;
}

// Only called for successful server responses. History entries contain a route
// index; the corresponding redacted snapshots are revalidated before display.
export function saveReport(store: Storage, report: EvidenceReport) {
  const value = parseSnapshot(report);
  const text = JSON.stringify(value);
  if (new TextEncoder().encode(text).length > MAX_REPORT_BYTES) throw new Error("REPORT_TOO_LARGE");
  const summary = Summary.parse({
    reportId: value.reportId, pairId: value.pair.pairId, runIds: value.runs.map((r) => r.id),
    source: value.source, generatedAt: value.generatedAt, scenarioId: value.pair.scenarioId,
  });
  const next = [summary, ...recentReports(store).filter((s) => s.reportId !== value.reportId)];
  const retained = next.slice(0, LIMIT);
  const key = reportKey(value.reportId);
  const previous = store.getItem(key);
  store.setItem(key, text);
  try {
    store.setItem(INDEX, JSON.stringify(retained));
  } catch (error) {
    if (previous === null) store.removeItem(key);
    else store.setItem(key, previous);
    throw error;
  }
  // A damaged index can leave orphaned reports. Only prune our v1 namespace.
  const keep = new Set(retained.map((entry) => reportKey(entry.reportId)));
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i));
  for (const old of keys) {
    if (old?.startsWith(PREFIX) && !keep.has(old)) store.removeItem(old);
  }
}

export function loadReport(store: Storage, kind: PageKind, id: string) {
  const list = recentReports(store);
  const entry = list.find((s) => kind === "runs" ? s.runIds.includes(id)
    : kind === "compare" ? s.pairId === id : s.reportId === id);
  if (!entry) return null;
  const text = store.getItem(reportKey(entry.reportId));
  if (!text) return null;
  if (text.length > MAX_REPORT_BYTES) throw new Error("INVALID_RECORD");
  const report = parseSnapshot(JSON.parse(text));
  if (report.source !== entry.source || report.reportId !== entry.reportId || report.pair.pairId !== entry.pairId ||
      report.pair.scenarioId !== entry.scenarioId || report.generatedAt !== entry.generatedAt ||
      report.runs.some((run, i) => run.id !== entry.runIds[i])) throw new Error("INVALID_RECORD");
  return { report, full: list.length >= LIMIT };
}
