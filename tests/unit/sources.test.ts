import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Shell } from "@/components/layout/shell";
import type { EvidenceReport } from "@/lib/schemas/report";

function render(source: EvidenceReport["source"]) {
  const props = { active: "Scenarios" as const, source, children: "Evidence" };
  return renderToStaticMarkup(createElement(Shell, props));
}

it("keeps the required Recorded notice above the content of the shared evidence layout", () => {
  const html = render("recorded");
  expect(html).toContain("RECORDED DEMO — not a live model execution");
  expect(html.indexOf("recorded-banner")).toBeLessThan(html.indexOf("<main"));
});

it("labels Live and deterministic runs separately without a Recorded banner", () => {
  for (const source of ["live", "deterministic_fixture"] as const) {
    const html = render(source);
    expect(html).toContain(source === "live" ? "Live" : "Deterministic fixture");
    expect(html).not.toContain("recorded-banner");
  }
});
