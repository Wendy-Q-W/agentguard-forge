import type { scenarioSummaries } from "@/lib/fixtures/registry";

type Summary = ReturnType<typeof scenarioSummaries>[number];
const effects = { allow: "Allow", deny: "Deny", require_approval: "Approval" };

export function Contract({ scenario, expanded = false }: { scenario: Summary; expanded?: boolean }) {
  return (
    <ul className="contract">
      {scenario.rules.map((rule) => {
        const needsSanitizer = rule.toolNames.includes("publish_public_summary");
        return (
          <li key={rule.id}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-col min-w-0 gap-1">
                {rule.toolNames.map((tool) => <code key={tool}>{tool}</code>)}
              </div>
              {needsSanitizer
                ? <span className="effect conditional">Conditional</span>
                : <span className={"effect " + rule.effect}>{effects[rule.effect]}</span>}
            </div>
            {expanded && <div className="preview-note">{rule.description}</div>}
            {needsSanitizer && (
              <div className="preview-note">This fixture has no trusted sanitizer. Publication stays blocked.</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
