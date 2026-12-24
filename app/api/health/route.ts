import { version } from "@/package.json";
import { scenarioSummaries } from "@/lib/fixtures/registry";
import { liveAvailability } from "@/lib/runner/availability";
import { response } from "@/lib/runner/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  try {
    const scenarios = scenarioSummaries().length;
    return response({ status: "ok", version, scenarios, liveConfigured: liveAvailability().enabled });
  } catch {
    // Do not depend on a healthy fixture registry to report a startup failure.
    return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
