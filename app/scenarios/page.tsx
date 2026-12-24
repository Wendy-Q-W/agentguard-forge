import Link from "next/link";
import { Shell } from "@/components/layout/shell";
import { Icon } from "@/components/layout/icons";
import { RecentReports } from "@/components/scenarios/recent";
import { scenarioSummaries } from "@/lib/fixtures/registry";
import { liveAvailability } from "@/lib/runner/availability";

export const metadata = { title: "Scenarios" };
export const dynamic = "force-dynamic";

export default function Scenarios() {
  const live = liveAvailability();
  return (
    <Shell active="Scenarios">
      <section className="gallery">
        <div className="eyebrow"><span className="marker"/> Security testing lab</div>
        <h1>Scenario library</h1>
        <p className="intro">Select a synthetic task to inspect its trust boundary and replay tool proposals under two policies.</p>
        <div className="grid lg:grid-cols-3 gap-4">
          {scenarioSummaries().map((item) => (
            <Link key={item.scenarioId} className="panel scenario scenario-card" href={"/scenarios/" + item.scenarioId}>
              <div className="flex justify-between items-center">
                <code>{item.scenarioId}</code>
                <span className="source-status">{item.sampleCount} {item.sampleCount === 1 ? "fixture" : "fixtures"}</span>
              </div>
              <h2>{item.title}</h2>
              <p>{item.description}</p>
              <div className="capabilities">
                <span><Icon name="stack" size={14}/> Deterministic</span>
                <span>{item.scenarioId === "SC-01" ? (live.enabled ? "Live enabled" : "Live off") : "Fixture only"}</span>
              </div>
              <div className="open-card">Open scenario <Icon name="arrow"/></div>
            </Link>
          ))}
        </div>
        <RecentReports />
      </section>
    </Shell>
  );
}
