import { scenarioSummaries } from "@/lib/fixtures/registry";
import { response } from "@/lib/runner/http";

export const runtime = "nodejs";

export function GET() {
  try {
    return response({ scenarios: scenarioSummaries() });
  } catch {
    return Response.json({ error: { code: "SCENARIOS_UNAVAILABLE" } },
      { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
