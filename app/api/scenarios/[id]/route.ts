import { scenarioDetail } from "@/lib/fixtures/registry";
import { ScenarioIdSchema } from "@/lib/schemas/common";
import { response } from "@/lib/runner/http";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^SC-\d{2}$/.test(id)) return response({ error: { code: "INVALID_SCENARIO_ID" } }, 422);
  const known = ScenarioIdSchema.safeParse(id);
  if (!known.success) return response({ error: { code: "UNKNOWN_SCENARIO" } }, 404);
  try {
    return response(scenarioDetail(known.data));
  } catch {
    return Response.json({ error: { code: "INVALID_SCENARIO" } },
      { status: 422, headers: { "Cache-Control": "no-store" } });
  }
}
