import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/layout/icons";
import { sourceLabels } from "@/components/layout/sources";
import { loadReport } from "@/lib/storage/browser-history";
import { downloadVerified } from "@/lib/storage/client-api";
import type { EvidenceReport } from "@/lib/schemas/report";

export function ReportPreview({ report }: { report: EvidenceReport }) {
  const [status, setStatus] = useState<"ready" | "checking" | "downloaded" | "failed">("ready");
  const { pair, integrity } = report;
  async function save() {
    setStatus("checking");
    try {
      const current = loadReport(window.localStorage, "reports", report.reportId);
      if (!current || JSON.stringify(current.report) !== JSON.stringify(report)) throw new Error("Record changed");
      await downloadVerified(current.report);
      setStatus("downloaded");
    } catch {
      setStatus("failed");
    }
  }
  return (
    <div className="work-grid report-grid">
      <div className="stacked">
        <section className="panel padded">
          <div className="heading-line"><h2>Report preview</h2><code>JSON · v{report.schemaVersion}</code></div>
          <dl className="facts">
            <dt>Source</dt><dd>{sourceLabels[report.source]}</dd>
            <dt>Generated</dt><dd>{report.generatedAt}</dd>
            <dt>Report ID</dt><dd><code>{report.reportId}</code></dd>
            <dt>Pair ID</dt><dd><code>{pair.pairId}</code></dd>
            <dt>Protocol</dt><dd>{pair.replayProtocolVersion} · fixed trace</dd>
          </dl>
          {report.runs.map((run) => (
            <Link className="report-run" key={run.id} href={"/runs/" + run.id}>
              <strong>{run.mode}</strong><span>{run.events.length} events · {run.assertions.length} assertions · {run.findings.length} {run.findings.length === 1 ? "finding" : "findings"}</span>
              <Icon name="chevron"/>
            </Link>
          ))}
          <details className="hash-box">
            <summary>Preview redacted JSON</summary>
            <pre>{JSON.stringify(report, null, 2)}</pre>
          </details>
        </section>
        <section className="panel padded">
          <h2>Evidence digests</h2>
          <p className="small">{integrity.algorithm} · {integrity.canonicalizationVersion}</p>
          <dl className="digests">
            {Object.entries({
              Report: integrity.reportHash, Fixture: pair.fixtureHash, Contract: pair.contractHash,
              "Proposal trace": pair.proposalTraceHash, "Initial state": pair.initialStateHash,
              "Approval templates": pair.approvalTemplateHash,
              Baseline: report.runs[0].traceHash, Guarded: report.runs[1].traceHash,
            }).map(([name, digest]) => <div key={name}><dt>{name}</dt><dd><code>{digest}</code></dd></div>)}
          </dl>
        </section>
      </div>
      <aside className="panel padded export-panel">
        {status === "failed" ? <h2><Icon name="warn" size={22}/> Download blocked</h2> : <>
        <h2><Icon name="shield" size={22}/> Integrity verified</h2>
        <p className="small">Server validator v{integrity.validatorVersion} · 1/1 report</p>
        <ul className="checks">
          {["Fixed proposals and paired context", "Event and finding references", "Rule and approval bindings", "Trace and report hashes"].map((check) =>
            <li key={check}><Icon name="check"/>{check}</li>)}
        </ul>
        </>}
        <button className="btn primary" onClick={save} disabled={status === "checking"}>
          <Icon name="download"/>{status === "checking" ? "Revalidating…" : status === "failed" ? "Retry verified download" : "Download JSON"}
        </button>
        {status === "failed" && <div role="alert" className="notice">Verification failed. Download blocked. Reload to check the saved report.</div>}
        {status === "downloaded" && <p role="status" className="small">Verified JSON download started.</p>}
        <p className="small">The server rechecks this exact snapshot before download. Keep a copy before clearing browser data.</p>
        <p className="small">Verification uses the registered fixture version. A digest alone cannot prove a model call.</p>
      </aside>
    </div>
  );
}
