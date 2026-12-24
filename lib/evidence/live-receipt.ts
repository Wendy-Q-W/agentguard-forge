import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import type { EvidenceReport } from "@/lib/schemas/report";

// The receipt binds a completed report to the deployment that issued it.
// Prefer a dedicated stable key so provider credential rotation is independent.
function receiptFor(digest: string) {
  const seed = process.env.AGF_REPORT_SIGNING_KEY || process.env.OPENAI_API_KEY;
  if (!seed) return null;
  const key = hkdfSync("sha256", seed, "agentguard-forge", "live-report-v1", 32);
  return createHmac("sha256", Buffer.from(key)).update("agf:live:v1:" + digest).digest();
}

// Only the live route calls this, after checking the original in-flight plan.
export function issueLiveReceipt(report: EvidenceReport) {
  const receipt = receiptFor(report.integrity.reportHash);
  if (!receipt || report.source !== "live" || !report.integrity.valid) throw new Error("Live receipt unavailable");
  return receipt.toString("hex");
}

export function verifyLiveReceipt(hash: string, signature: string | undefined) {
  if (!signature || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const expected = receiptFor(hash);
  return !!expected && timingSafeEqual(expected, Buffer.from(signature, "hex"));
}
