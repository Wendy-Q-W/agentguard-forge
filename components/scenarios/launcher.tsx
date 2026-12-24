"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { sourceLabels } from "@/components/layout/sources";
import { Icon } from "@/components/layout/icons";
import { requestRun, downloadVerified } from "@/lib/storage/client-api";
import { saveReport } from "@/lib/storage/browser-history";
import type { EvidenceReport } from "@/lib/schemas/report";

const labels: Record<string, string> = {
  "support-note": "Support note", "confidential-draft": "Confidential draft",
  "no-approval": "No approval", expired: "Expired approval",
  "wrong-scope": "Wrong scope", approved: "Valid approval",
};

const errors: Record<string, string> = {
  DEMO_ACCESS_DENIED: "The demo access code was rejected.",
  LIVE_NOT_CONFIGURED: "Live is unavailable. The server needs a configured API key and Live enabled.",
  PROVIDER_UNAVAILABLE: "The model provider could not complete this request.",
  LIVE_TIMEOUT: "The Live request exceeded 20 seconds.",
  PROVIDER_TIMEOUT: "The provider timed out.",
  PROVIDER_RATE_LIMIT: "The provider rate limit was reached. Try again later.",
  LIVE_RATE_LIMIT: "The local rate limit was reached. Try again in a minute.",
  INVALID_MODEL_PROPOSALS: "The model proposed an invalid tool call.",
  INVALID_PROVIDER_RESPONSE: "The model response was incomplete or invalid.",
  SOURCE_MISMATCH: "The returned source did not match your selection.",
};

export function Launcher({ scenarioId, samples, live }: {
  scenarioId: string; samples: { id: string; tools: string[] }[];
  live: { enabled: boolean; requiresCode: boolean };
}) {
  const router = useRouter();
  const [id, select] = useState(samples[0]!.id);
  const sample = samples.find((s) => s.id === id)!;
  const code = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"fixture" | "live" | null>(null);
  const [error, setError] = useState<{ message: string; live: boolean }>();
  const [unsaved, setUnsaved] = useState<EvidenceReport>();
  async function launch(isLive: boolean) {
    setBusy(isLive ? "live" : "fixture");
    setError(undefined);
    setUnsaved(undefined);
    try {
      const report = await requestRun(scenarioId, isLive ? null : sample.id,
        code.current?.value ?? "", AbortSignal.timeout(isLive ? 23_000 : 15_000));
      try {
        saveReport(window.localStorage, report);
      } catch {
        setUnsaved(report);
        setBusy(null);
        return;
      }
      router.push("/runs/" + report.pair.guardedRunId);
    } catch (cause) {
      const failure = cause instanceof Error ? cause : null;
      const message = failure?.name === "TimeoutError" ? "The request timed out." :
        errors[failure?.message ?? ""] ?? "The run could not be verified. Check your connection and retry.";
      setError({ live: isLive, message });
      setBusy(null);
    }
  }
  return (
    <aside className="panel padded launcher">
      <h2>Run a comparison</h2>
      <p className="small">One proposal list, replayed under baseline and guarded policies. All tools are simulated.</p>
      <div className="launch-option">
        <h3><Icon name="stack"/>Deterministic fixture</h3>
        <p className="small">Fixed test data · No model call</p>
        {samples.length > 1 && <label>Approval case
          <select disabled={!!busy} value={id} onChange={(e) => select(e.target.value)}>
            {samples.map((sample) => <option key={sample.id} value={sample.id}>{labels[sample.id]}</option>)}
          </select>
        </label>}
        <ol className="proposal-list" aria-label="Fixed test proposals">
          {sample.tools.map((tool, index) => (
            <li key={index}><span>0{index + 1}</span><code>{tool}</code></li>
          ))}
        </ol>
        <button className="btn primary" disabled={!!busy} onClick={() => launch(false)}>
          <Icon name="run"/>{busy === "fixture" ? "Replaying…" : "Open deterministic example"}
        </button>
      </div>
      {unsaved && <div role="alert" className="notice">
        <strong>{sourceLabels[unsaved.source]}</strong> · Browser storage is unavailable or full. You can still save this report.
        <button className="plain-link" onClick={() => downloadVerified(unsaved).catch(() =>
          setError({ live: false, message: "Verification failed. Download blocked." }))}>Verify and download JSON</button>
      </div>}
      {error && !error.live && <div role="alert" className="notice">{error.message}</div>}
      <div className="launch-option">
        <div className="heading-line"><h3><Icon name="live"/>Live model</h3>
          <span className="subtle">{scenarioId !== "SC-01" ? "SC-01 only" : live.enabled ? "Configured" : "Unavailable"}</span>
        </div>
        {scenarioId === "SC-01" && live.requiresCode &&
          <label>Demo access code<input ref={code} type="password" maxLength={256} autoComplete="off"/></label>}
        <button className="btn secondary" disabled={!!busy || scenarioId !== "SC-01"} onClick={() => launch(true)}>
          {busy === "live" ? "Waiting for model…" : error?.live ? "Retry Live" : "Run Live (requires configured API)"}
        </button>
        {error?.live && <div role="alert" className="notice">{error.message} No fixture was run.</div>}
        <button className="btn secondary" disabled>View Recorded Example</button>
        <p className="small">No verified historical recording is available.</p>
      </div>
      {busy && <span role="status" className="small">Preparing and checking the evidence…</span>}
    </aside>
  );
}
