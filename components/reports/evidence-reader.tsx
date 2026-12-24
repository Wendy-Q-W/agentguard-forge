"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell } from "@/components/layout/shell";
import { Icon } from "@/components/layout/icons";
import { Timeline } from "@/components/trace/timeline";
import { Comparison } from "@/components/compare/comparison";
import { ReportPreview } from "./report-preview";
import { loadReport, type PageKind } from "@/lib/storage/browser-history";
import { revalidate } from "@/lib/storage/client-api";
import { pairMetrics } from "@/lib/evaluation/metrics";

const titles = { runs: "Event timeline", compare: "Policy comparison", reports: "Evidence report" };
const tabs = { runs: "Timeline", compare: "Compare", reports: "Report" };
const icons = { runs: "trace", compare: "compare", reports: "report" } as const;
type Loaded = NonNullable<ReturnType<typeof loadReport>>;
type State = { status: "loading" | "missing" | "invalid" | "offline" } | ({ status: "ready" } & Loaded);

export function EvidenceReader({ kind, id: segment }: { kind: PageKind; id: string }) {
  // Next can escape colons in dynamic route segments on client navigation.
  // Colon is the only character in our ID alphabet that needs decoding.
  const id = segment.replace(/%3a/gi, ":");
  const [state, setState] = useState<State>({ status: "loading" });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      let record: Loaded | null;
      try {
        record = loadReport(window.localStorage, kind, id);
      } catch {
        setState({ status: "invalid" });
        return;
      }
      if (!record) {
        setState({ status: "missing" });
        return;
      }
      try {
        await revalidate(record.report, AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]));
        pairMetrics(record.report);
        if (!controller.signal.aborted) setState({ ...record, status: "ready" });
      } catch (error) {
        if (controller.signal.aborted) return;
        const offline = error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError");
        setState({ status: offline ? "offline" : "invalid" });
      }
    }
    function refresh() {
      setState({ status: "loading" });
      setRetry((n) => n + 1);
    }
    const timer = window.setTimeout(read, 0);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", refresh);
      controller.abort();
    };
  }, [kind, id, retry]);

  if (state.status !== "ready") {
    const loading = state.status === "loading";
    const messages = {
      loading: ["Checking evidence…", "Reading this browser’s local history and verifying the report."],
      missing: ["No local record found", "This link belongs to a run on another browser or a record that is no longer stored here."],
      invalid: ["Verification failed", "This record is damaged, untrusted or no longer verifiable. Comparison and download are blocked."],
      offline: ["Verification unavailable", "The server could not be reached in time. Check your connection and retry."],
    };
    const [title, text] = messages[state.status]!;
    return <Shell active="Scenarios">
      <section className="state-panel panel" role={loading ? "status" : "alert"}>
        <Icon name={loading ? "clock" : "warn"} size={28}/>
        <h1>{title}</h1><p>{text}</p>
        {!loading && <div className="flex gap-3 flex-wrap">
          <Link className="btn primary" href="/scenarios/SC-01">Open deterministic example</Link>
          {state.status !== "missing" && <button className="btn secondary" onClick={() => {
            setState({ status: "loading" }); setRetry((n) => n + 1);
          }}>Retry verification</button>}
        </div>}
      </section>
    </Shell>;
  }
  const { report, full } = state;
  const run = report.runs.find((r) => r.id === id) ?? report.runs[1];
  const routes = { runs: "/runs/" + run.id, compare: "/compare/" + report.pair.pairId, reports: "/reports/" + report.reportId };
  return (
    <Shell active="Scenarios" source={report.source}>
      <div className="work">
        <Link href={"/scenarios/" + report.pair.scenarioId} className="back-link">
          <Icon name="back" size={15}/>{report.pair.scenarioId} · Scenario setup
        </Link>
        <div className="workspace-title">
          <h1>{titles[kind]}</h1>
          <div className="verified"><Icon name="shield"/> {kind === "reports" ? "Verified preview" : "Verified evidence"}</div>
        </div>
        <p className="metadata">
          <code>{report.pair.fixtureId ?? run.runConfig.resolvedModelId}</code>
          <span>Pair {report.pair.pairId.slice(0, 8)}</span>
          <span>Contract v{run.contractVersion}</span><span>{report.sourceDescription}</span>
        </p>
        {full && <p className="notice">History is full. Export important reports before your next run replaces the oldest pair.</p>}
        <nav aria-label="Evidence" className="evidence-nav">
          {(["runs", "compare", "reports"] as const).map((key) => (
            <Link key={key} href={routes[key]} aria-current={kind === key ? "page" : undefined}>
              <Icon name={icons[key]}/>{tabs[key]}
            </Link>
          ))}
        </nav>
        {kind === "runs" && <Timeline key={run.id} report={report} run={run}/>}
        {kind === "compare" && <Comparison report={report}/>}
        {kind === "reports" && <ReportPreview report={report}/>}
      </div>
    </Shell>
  );
}
