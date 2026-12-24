import type { ModelToolProposal } from "@/lib/schemas/model-proposal";
import type { RunRecord } from "@/lib/schemas/run";
import type { EvidenceReport } from "@/lib/schemas/report";
import { hash } from "./hash";

export function proposalTraceHash(proposals: readonly Pick<ModelToolProposal, "toolName" | "args">[]) {
  return hash(proposals.map(({ toolName, args }, index) => ({
    seq: index + 1, toolName, canonicalArgs: args,
  })));
}

export function traceHash(run: Pick<RunRecord, "proposals" | "proposalLabels" | "approvals" | "events" | "assertions" | "findings">) {
  const { proposals, proposalLabels, approvals, events, assertions, findings } = run;
  return hash({ proposals, proposalLabels, approvals, events, assertions, findings });
}

export function reportHash(report: EvidenceReport) {
  const { integrity, ...body } = report;
  const { validatorVersion, canonicalizationVersion, algorithm } = integrity;
  return hash({ ...body, integrity: { validatorVersion, canonicalizationVersion, algorithm } });
}
