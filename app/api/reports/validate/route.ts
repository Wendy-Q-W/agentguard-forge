import { validateReport } from "@/lib/evidence/validate-report";
import { readRequestJson, RequestFailure, response } from "@/lib/runner/http";
import { EvidenceReportSchema, MAX_REPORT_BYTES } from "@/lib/schemas/report";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const raw = await readRequestJson(request, MAX_REPORT_BYTES);
    const verdict = validateReport(raw);
    if (!verdict.valid) return response(verdict, 422);
    // Return only the fields needed to bind a verdict to the submitted snapshot.
    const report = EvidenceReportSchema.parse(raw);
    return response({
      ...verdict, source: report.source, reportId: report.reportId, reportHash: report.integrity.reportHash,
    });
  } catch (error) {
    const failure = error instanceof RequestFailure ? error : new RequestFailure(422, "INVALID_REPORT");
    return response({ valid: false, errors: [failure.code] }, failure.status);
  }
}
