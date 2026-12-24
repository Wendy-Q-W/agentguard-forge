import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createValidatedReport } from "@/lib/evidence/validate-report";
import { fixturePlan } from "@/lib/replay/protocol";
import { parseRequest, response, failureResponse, RequestFailure } from "@/lib/runner/http";
import { Id, ScenarioIdSchema } from "@/lib/schemas/common";

export const runtime = "nodejs";
const Input = z.strictObject({ scenarioId: ScenarioIdSchema, fixtureId: Id });

export async function POST(request: Request) {
  try {
    const { scenarioId, fixtureId } = await parseRequest(request, Input);
    const plan = fixturePlan(scenarioId, fixtureId, randomUUID());
    return response(createValidatedReport(plan));
  } catch (error) {
    return failureResponse(error instanceof RangeError ? new RequestFailure(422, "UNKNOWN_FIXTURE") : error);
  }
}
