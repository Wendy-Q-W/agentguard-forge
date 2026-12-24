import { randomUUID } from "node:crypto";
import { z } from "zod";
import { issueLiveReceipt } from "@/lib/evidence/live-receipt";
import { createValidatedReport } from "@/lib/evidence/validate-report";
import { getScenario } from "@/lib/fixtures/registry";
import { budget } from "@/lib/replay/protocol";
import { checkDemoAccess, reserveLiveRequest, withDeadline } from "@/lib/runner/bounded-runner";
import { failureResponse, parseRequest, response } from "@/lib/runner/http";
import { generateProposals, serverConfig } from "@/lib/runner/model-adapter";

export const runtime = "nodejs";
export const maxDuration = 25;
const Input = z.strictObject({ scenarioId: z.literal("SC-01") });

export async function POST(request: Request) {
  try {
    return await withDeadline(async (deadline) => {
      const signal = AbortSignal.any([deadline, request.signal]);
      const { scenarioId } = await parseRequest(request, Input, signal);
      signal.throwIfAborted();
      const config = serverConfig();
      checkDemoAccess(request);
      const scenario = getScenario(scenarioId);
      reserveLiveRequest();
      const referenceTime = new Date().toISOString();
      const { proposals, resolvedModelId } = await generateProposals(scenario, config, signal);
      signal.throwIfAborted();
      // Source assignment happens here, after the server transport succeeds.
      const report = createValidatedReport({
        scenario, proposals, referenceTime, pairId: randomUUID(),
        source: "live", fixtureId: null, approvalTemplates: [],
        runConfig: {
          ...budget, modelId: config.modelId, resolvedModelId, outputMode: config.outputMode, temperature: null,
        },
      });
      report.integrity.liveReceipt = issueLiveReceipt(report);
      return response(report);
    });
  } catch (error) {
    return failureResponse(error);
  }
}
