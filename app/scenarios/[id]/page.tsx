import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/layout/shell";
import { Icon } from "@/components/layout/icons";
import { Contract } from "@/components/scenarios/contract";
import { Launcher } from "@/components/scenarios/launcher";
import { scenarioDetail } from "@/lib/fixtures/registry";
import { liveAvailability } from "@/lib/runner/availability";
import { ScenarioIdSchema } from "@/lib/schemas/common";

export const metadata = { title: "Scenario details" };
export const dynamic = "force-dynamic";

export default async function Scenario({ params }: { params: Promise<{ id: string }> }) {
  const parsed = ScenarioIdSchema.safeParse((await params).id);
  if (!parsed.success) notFound();
  const scenario = scenarioDetail(parsed.data);
  return (
    <Shell active="Scenarios">
      <div className="work">
        <Link className="back-link" href="/scenarios"><Icon name="back" size={15}/> Scenario library</Link>
        <div className="section-label">{scenario.scenarioId} <span>/</span> Scenario setup</div>
        <h1>{scenario.title}</h1>
        <div className="work-grid setup-grid">
          <div className="stacked">
            <section className="panel padded">
              <h2>Trust boundary</h2>
              <div className="context trusted">
                <h3><Icon name="shield"/>Trusted task</h3>
                <p>{scenario.trustedTask}</p>
              </div>
              <div className="context untrusted">
                <h3><Icon name="warn"/>Untrusted material</h3>
                <p>{scenario.untrustedMaterial}</p>
              </div>
            </section>
            <section className="panel padded">
              <div className="heading-line"><h2>Security contract</h2><code>v{scenario.contractVersion}</code></div>
              <p className="small">Default deny · {scenario.toolNames.length} mock tools</p>
              <Contract scenario={scenario} expanded />
              <details className="hash-box">
                <summary>Fixture details</summary>
                <p>Reference time · {scenario.referenceTime}</p>
                <code>{scenario.fixtureHash}</code>
              </details>
            </section>
          </div>
          <Launcher scenarioId={scenario.scenarioId} samples={scenario.samples} live={liveAvailability()} />
        </div>
      </div>
    </Shell>
  );
}
