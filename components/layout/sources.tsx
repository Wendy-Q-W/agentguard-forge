import type { EvidenceReport } from "@/lib/schemas/report";

export const sourceLabels = {
  deterministic_fixture: "Deterministic fixture", live: "Live", recorded: "Recorded",
};

export function SourceBanner({ source }: { source?: EvidenceReport["source"] }) {
  return source === "recorded" ? (
    <div role="status" className="recorded-banner">RECORDED DEMO — not a live model execution</div>
  ) : null;
}
