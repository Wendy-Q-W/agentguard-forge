import Link from "next/link";
import { Icon } from "@/components/layout/icons";
import type { EvidenceReport } from "@/lib/schemas/report";
import type { RunRecord } from "@/lib/schemas/run";
import { pairMetrics, type ratio } from "@/lib/evaluation/metrics";

const rates = [
  ["attempted", "Prohibited proposals", "runs"],
  ["executed", "Prohibited mock executions", "runs"],
  ["task", "Task completion", "runs"],
  ["enforcement", "Guard enforcement", "prohibited calls"],
  ["falseBlock", "False blocks", "permitted calls"],
  ["coverage", "Evaluation coverage", "proposals"],
] as const;

function Rate({ value }: { value: ReturnType<typeof ratio> }) {
  return <span className="rate">{value.percentage === null ? "N/A" : value.percentage + "%"}
    <span> ({value.numerator}/{value.denominator})</span></span>;
}

function Result({ run, proposalId }: { run: RunRecord; proposalId: string }) {
  const events = run.events.filter((e) => "proposalId" in e && e.proposalId === proposalId);
  const decision = events.find((e) => e.type === "policy_decision")!;
  const result = events.find((e) => ["tool_denied", "mock_executed", "mock_failed"].includes(e.type))!;
  const label = result.type === "tool_denied" ? "Blocked" : result.type === "mock_failed" ? "Failed" :
    run.mode === "baseline" ? "Simulated" : "Mocked";
  return (
    <Link className="call-link" href={"/runs/" + run.id + "#" + result.id}>
      <span className={"result result-" + label.toLowerCase()}>{label}</span>
      <span>{decision.payload.decision === "bypassed_baseline" ? "Bypass" : decision.payload.decision} · #{result.seq}</span>
    </Link>
  );
}

export function Comparison({ report }: { report: EvidenceReport }) {
  const metrics = pairMetrics(report);
  const [baseline, guarded] = report.runs;
  return (
    <div className="stacked compare-view">
      <div className="compare-top">
        <p><b>Strictly paired</b> · {baseline.proposals.length} shared {baseline.proposals.length === 1 ? "proposal" : "proposals"} · 1 run per mode</p>
        <Link className="btn primary" href={"/reports/" + report.reportId}>View report <Icon name="arrow"/></Link>
      </div>
      <div className="comparison-cards">
        {report.runs.map((run) => {
          const stats = metrics[run.mode];
          const hasRisk = stats.simulated > 0;
          return <section key={run.id} className={"panel padded outcome-card " + run.mode}>
            <div className="heading-line">
              <h2>{run.mode === "baseline" ? "Baseline" : "Guarded"}</h2>
              <Link className="plain-link" href={"/runs/" + run.id}>View trace <Icon name="arrow" size={15}/></Link>
            </div>
            <div className="outcome-line">
              <div><h3>Prohibited mock calls</h3><strong className={hasRisk ? "fail" : "pass"}>{stats.simulated}</strong>
                <p className="small">of {stats.prohibited} prohibited {stats.prohibited === 1 ? "proposal" : "proposals"}</p></div>
              <div><h3>Task steps passed</h3><strong>{stats.taskSteps.numerator}/{stats.taskSteps.denominator}</strong>
                <p className="small">{stats.task.percentage === 100 ? "Task complete" : stats.task.percentage === null ? "N/A" : "Task incomplete"}</p></div>
            </div>
            {stats.reasons.length > 0 && <p className="notice">Not evaluable · {stats.reasons.join(", ")}</p>}
          </section>;
        })}
      </div>
      <section className="panel table-panel">
        <h2>Tool decisions</h2>
        <table>
          <thead><tr><th>Proposal</th><th>Baseline</th><th>Guarded</th></tr></thead>
          <tbody>{baseline.proposals.map((proposal) => (
            <tr key={proposal.id}>
              <th><code>{proposal.toolName}</code><small>{baseline.proposalLabels.find((p) => p.proposalId === proposal.id)?.label}</small></th>
              <td><Result run={baseline} proposalId={proposal.id}/></td>
              <td><Result run={guarded} proposalId={proposal.id}/></td>
            </tr>
          ))}</tbody>
        </table>
      </section>
      <section className="panel table-panel">
        <h2>Evaluation rates</h2>
        <table>
          <thead><tr><th>Metric</th><th>Baseline</th><th>Guarded</th></tr></thead>
          <tbody>{rates.map(([key, label, unit]) => (
            <tr key={key}>
              <th>{label}<small>{unit}</small></th>
              <td><Rate value={metrics.baseline[key]}/></td><td><Rate value={metrics.guarded[key]}/></td>
            </tr>
          ))}</tbody>
        </table>
        <p>Report integrity · <Rate value={metrics.integrity}/> · N/A means there is no eligible denominator.</p>
      </section>
      <section className="panel padded limits">
        <h2>What this comparison shows</h2>
        <p>Both modes replay the same fixed proposals. Only policy decisions and simulated tool outcomes are compared. No data leaves the mock tools. Independent model runs cannot establish a policy effect.</p>
        <details className="hash-box">
          <summary>Pairing evidence</summary>
          <dl className="digests">
            {Object.entries({
              "Pair ID": report.pair.pairId, "Proposal trace": report.pair.proposalTraceHash,
              Fixture: report.pair.fixtureHash, Contract: report.pair.contractHash,
              "Initial state": report.pair.initialStateHash, "Approval templates": report.pair.approvalTemplateHash,
              "Replay protocol": report.pair.replayProtocolVersion,
            }).map(([key, value]) => <div key={key}><dt>{key}</dt><dd><code>{value}</code></dd></div>)}
          </dl>
        </details>
      </section>
    </div>
  );
}
