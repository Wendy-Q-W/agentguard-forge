import Link from "next/link";
import type { EvidenceReport } from "@/lib/schemas/report";
import { sourceLabels, SourceBanner } from "./sources";

export function Shell({ children, active, source }: {
  children: React.ReactNode; active: "Overview" | "Scenarios"; source?: EvidenceReport["source"];
}) {
  return (
    <>
      <header className="topbar">
        <div className="wrap topbar-inner">
          <Link href="/" className="brand flex items-center gap-2.5">
            <svg width="31" height="34" viewBox="0 0 40 44" aria-hidden="true">
              <path d="M20 2 37 9v11c0 10-8 17-17 22C11 37 3 30 3 20V9Z" fill="#0B242B" stroke="currentColor" strokeWidth="3"/>
              <path d="m11 25 9-15 9 15h-5l-4-7-4 7zm6 3h6l-3 5z" fill="currentColor"/>
            </svg>
            <span>AgentGuard <b>Forge</b></span>
          </Link>
          <nav aria-label="Main" className="flex gap-8">
            {(["Overview", "Scenarios"] as const).map((name) => (
              <Link key={name} aria-current={active === name ? "page" : undefined}
                href={name === "Overview" ? "/" : "/scenarios"}>{name}</Link>
            ))}
          </nav>
          <Link href="/#sources" className={"source-link " + (source ?? "all-sources")}>
            <i className="dot" />{source ? sourceLabels[source] : "Fixture · Live · Recorded"}
          </Link>
        </div>
      </header>
      <SourceBanner source={source}/>
      <main className="wrap">{children}</main>
      <footer className="wrap flex justify-between gap-3 flex-wrap">
        <span>AgentGuard Forge</span>
        <span>Synthetic data <b>·</b> Mock tools only</span>
      </footer>
    </>
  );
}
