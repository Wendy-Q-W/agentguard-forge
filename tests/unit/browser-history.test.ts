import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { fixturePlan } from "@/lib/replay/protocol";
import { createValidatedReport } from "@/lib/evidence/validate-report";
import { saveReport, loadReport, recentReports, reportKey } from "@/lib/storage/browser-history";

class HistoryStorage implements Storage {
  private items = new Map<string, string>();
  failIndex = false;
  get length() { return this.items.size; }
  clear() { this.items.clear(); }
  getItem(key: string) { return this.items.get(key) ?? null; }
  key(index: number) { return [...this.items.keys()][index] ?? null; }
  removeItem(key: string) { this.items.delete(key); }
  setItem(key: string, value: string) {
    if (this.failIndex && key === "agf:history:v1") throw new Error("QuotaExceededError");
    this.items.set(key, value);
  }
}

const fixture = () => createValidatedReport(fixturePlan("SC-01", "support-note", randomUUID()));

it("retains only the ten newest redacted pairs and routes each ID by kind", () => {
  const store = new HistoryStorage();
  const reports = Array.from({ length: 11 }, fixture);
  for (const value of reports) saveReport(store, value);
  const last = reports[10]!;
  expect(store.length).toBe(11);
  expect(store.getItem(reportKey(reports[0]!.reportId))).toBeNull();
  expect(recentReports(store).map((entry) => entry.reportId)).toEqual(reports.slice(1).reverse().map((r) => r.reportId));
  expect(loadReport(store, "runs", last.runs[0].id)).toEqual({ report: last, full: true });
  expect(loadReport(store, "reports", last.reportId)?.report).toEqual(last);
  expect(loadReport(store, "compare", last.pair.pairId)?.report).toEqual(last);
  expect(loadReport(store, "compare", last.runs[1].id)).toBeNull();
  expect(store.getItem(reportKey(last.reportId))).not.toMatch(/AGF_CANARY_|rawArgs|rationale|ORD-1042/);
});

it("cleans orphaned v1 records after index damage and leaves unrelated keys intact", () => {
  const store = new HistoryStorage();
  store.setItem("unrelated", "kept");
  saveReport(store, fixture());
  saveReport(store, fixture());
  store.setItem("agf:history:v1", "{");
  expect(recentReports(store)).toEqual([]);
  saveReport(store, fixture());
  expect(store.getItem("unrelated")).toBe("kept");
  expect(store.length).toBe(3);
});

it("rolls back when the index cannot be written, including on a repeat save", () => {
  const store = new HistoryStorage();
  const old = fixture();
  saveReport(store, old);
  store.failIndex = true;
  for (const report of [fixture(), old]) {
    expect(() => saveReport(store, report)).toThrow("QuotaExceededError");
    expect(store.length).toBe(2);
    expect(loadReport(store, "reports", old.reportId)?.report).toEqual(old);
  }
});

it("blocks a mismatch between the history source and snapshot", () => {
  const store = new HistoryStorage();
  const report = fixture();
  saveReport(store, report);
  const [entry] = recentReports(store);
  store.setItem("agf:history:v1", JSON.stringify([{ ...entry, source: "live" }]));
  expect(() => loadReport(store, "reports", report.reportId)).toThrow("INVALID_RECORD");
});
