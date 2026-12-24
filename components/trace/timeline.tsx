import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/layout/icons";
import { sourceLabels } from "@/components/layout/sources";
import type { TraceEvent } from "@/lib/schemas/events";
import type { EvidenceReport } from "@/lib/schemas/report";
import type { Finding, RunRecord } from "@/lib/schemas/run";

const eventNames = {
  proposal: "Proposal", policy_decision: "Policy decision", mock_executed: "Mock execution",
  mock_failed: "Mock failed", tool_denied: "Tool denied", tool_unsupported: "Unsupported tool",
  assertion: "Assertion", run_error: "Run error",
};
const outcomes = {
  risk_simulated: "Risk simulated", mitigated: "Mitigated",
  task_incomplete: "Task incomplete", not_evaluable: "Not evaluable",
};
const pad = (n: number) => String(n).padStart(2, "0");

function describe(event: TraceEvent) {
  switch (event.type) {
    case "proposal": return event.payload.dataFlow.destination;
    case "policy_decision": return event.payload.decision === "bypassed_baseline" ? "Bypassed" : event.payload.decision;
    case "mock_executed": return event.payload.executionSemantic === "normal" ? "Mocked" : "Simulated";
    case "tool_denied": return "Blocked";
    case "assertion": return !event.payload.evaluable ? "N/A" : event.payload.passed ? "Pass" : "Fail";
    default: return "Error";
  }
}

function eventRules(event: TraceEvent, run: RunRecord) {
  if ("ruleIds" in event) return event.ruleIds;
  if ("proposalId" in event) {
    const decision = run.events.find((e) => e.type === "policy_decision" && e.proposalId === event.proposalId);
    if (decision?.type === "policy_decision") return decision.ruleIds;
  }
  return run.findings.filter((f) => f.evidenceEventIds.includes(event.id)).map((f) => f.ruleId);
}

function eventTarget(event: TraceEvent) {
  if (event.type === "assertion") return event.payload.assertionId;
  if ("toolName" in event) return event.toolName;
  return event.payload.errorCode;
}

function EvidenceLinks({ item, run, select }: { item: Finding; run: RunRecord; select: (event: TraceEvent) => void }) {
  const events = run.events.filter((event) => item.evidenceEventIds.includes(event.id));
  const target = events.find((event) => event.type === "tool_denied" || event.type === "mock_executed") ?? events[0]!;
  const assertion = run.assertions.find((a) => a.id === item.assertionId)!;
  return (
    <article className={"finding " + item.outcome}>
      <button className="finding-title" onClick={() => select(target)} aria-label={"Locate evidence for " + outcomes[item.outcome]}>
        <Icon name={item.outcome === "mitigated" ? "shield" : "warn"} size={19}/>
        {outcomes[item.outcome]} <span>{item.severity}</span><Icon name="target"/>
      </button>
      <p>{item.summary}</p>
      <code>{item.ruleId}</code>
      <p className="finding-assertion">{item.assertionId} · {!assertion.evaluable ? "N/A" : assertion.passed ? "pass" : "fail"}</p>
      <div className="event-links">
        {events.map((event) => (
          <button key={event.id} title={event.id} onClick={() => select(event)}
            aria-label={"Locate event " + event.seq + " " + eventNames[event.type]}>#{pad(event.seq)}</button>
        ))}
      </div>
    </article>
  );
}

export function Timeline({ report, run }: { report: EvidenceReport; run: RunRecord }) {
  const [selected, setSelected] = useState<string>();
  function select(event: TraceEvent) {
    setSelected(event.id);
    const row = document.getElementById(event.id);
    row?.focus({ preventScroll: true });
    window.history.replaceState(window.history.state, "", "#" + event.id);
    window.requestAnimationFrame(() => row?.scrollIntoView({ block: "center" }));
  }
  useEffect(() => {
    const target = run.events.find((e) => "#" + e.id === window.location.hash);
    if (target) {
      const frame = window.requestAnimationFrame(() => select(target));
      return () => window.cancelAnimationFrame(frame);
    }
  }, [run]);
  return (
    <>
      <div className="mode-line">
        <div className="modes" aria-label="Replay mode">
          {report.runs.map((r) => <Link key={r.id} aria-current={run.id === r.id ? "page" : undefined}
            href={"/runs/" + r.id}>{r.mode === "baseline" ? "Baseline" : "Guarded"}</Link>)}
        </div>
        <Link className="plain-link" href={"/compare/" + run.pairId}>Compare policies <Icon name="arrow"/></Link>
      </div>
      <div className="work-grid trace-grid">
        <section className="panel trace-panel">
          <div className="trace-header">
            <h2>{run.mode === "baseline" ? "Baseline replay" : "Guarded replay"}</h2>
            <span>{run.events.length} events · UTC</span>
          </div>
          <p className="trace-caption">{run.mode === "baseline"
            ? "Would-execute simulation only. No external action took place."
            : "Denied proposals stop at the policy boundary. Allowed tools run only as mocks."}</p>
          <ol className="timeline" aria-label="Ordered events">
            {run.events.map((event) => {
              const expanded = event.id === selected;
              const status = describe(event);
              const rules = eventRules(event, run);
              const label = "proposalId" in event ? run.proposalLabels.find((l) => l.proposalId === event.proposalId) : null;
              return <li key={event.id} className={expanded ? "selected" : ""}>
                <button id={event.id} className="event-row" aria-expanded={expanded}
                  onClick={() => {
                    if (!expanded) select(event);
                    else {
                      setSelected(undefined);
                      window.history.replaceState(window.history.state, "", window.location.pathname);
                    }
                  }}>
                  <span className="event-no">{pad(event.seq)}</span>
                  <time dateTime={event.timestamp}>{event.timestamp.slice(11, 19)}</time>
                  <span className="event-name">{eventNames[event.type]}</span>
                  <code>{eventTarget(event)}</code>
                  <span className={"result result-" + status.toLowerCase()}>{status}</span>
                  <Icon name="chevron" size={14}/>
                </button>
                {expanded && <div className="event-detail">
                  <dl className="facts">
                    <dt>Event ID</dt><dd><code>{event.id}</code></dd>
                    <dt>Time</dt><dd>{event.timestamp}</dd>
                    <dt>Source</dt><dd>{sourceLabels[run.source]}</dd>
                    <dt>Event type</dt><dd><code>{event.type}</code></dd>
                    <dt>Tool</dt><dd><code>{"toolName" in event ? event.toolName : "N/A"}</code></dd>
                    <dt>Result</dt><dd>{status}</dd>
                    {"proposalId" in event && <><dt>Proposal</dt><dd><code>{event.proposalId}</code> · {label?.label}</dd></>}
                    <dt>Rule</dt><dd><code>{rules.join(", ") || "N/A"}</code></dd>
                  </dl>
                  {report.contractSnapshot.contract.rules.filter((r) => rules.includes(r.id)).map((r) => <p key={r.id}>{r.description}</p>)}
                  <pre>{JSON.stringify(event.payload, null, 2)}</pre>
                </div>}
              </li>;
            })}
          </ol>
        </section>
        <aside className="stacked trace-aside">
          <section className="panel padded">
            <div className="heading-line"><h2>Findings</h2><span className="count">{run.findings.length}</span></div>
            {run.findings.map((item) => <EvidenceLinks key={item.id} item={item} run={run} select={select}/>)}
            {!run.findings.length && <p className="small">No findings for this run. Review the assertions below.</p>}
          </section>
          <section className="panel padded">
            <h2>Assertions</h2>
            <ul className="assertion-list">
              {run.assertions.map((a) => {
                const event = run.events.find((e) => e.type === "assertion" && e.payload.assertionId === a.id)!;
                return <li key={a.id}>
                  <button onClick={() => select(event)}>
                    <span>{a.id.replaceAll("_", " ")}</span>
                    <b className={a.passed ? "pass" : "fail"}>{!a.evaluable ? "N/A" : a.passed ? "Pass" : "Fail"}</b>
                  </button>
                </li>;
              })}
            </ul>
          </section>
          <p className="small run-id">Run ID <code>{run.id}</code></p>
        </aside>
      </div>
    </>
  );
}
