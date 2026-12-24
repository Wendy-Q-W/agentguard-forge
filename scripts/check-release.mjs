// Run after a production build. Only paths and categories are reported.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, lstatSync } from "node:fs";
import { join } from "node:path";

const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
  { encoding: "utf8" }).split("\0").filter(Boolean);
const statics = readdirSync(".next/static", { recursive: true })
  .filter((name) => /\.(?:js|css|map|json)$/i.test(name)).map((name) => join(".next/static", name));
if (!statics.some((name) => name.endsWith(".js"))) throw new Error("Build the production app first");

const suspect = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{35,}|vcp_[\w-]{24,}|AKIA[A-Z0-9]{16})\b/,
  /^(?:export\s+)?(?:OPENAI_API_KEY|DEMO_ACCESS_CODE|AGF_REPORT_SIGNING_KEY|VERCEL_TOKEN)[ \t]*=[ \t]*[^#\s]/m,
  /https:\/\/[^\s/]+:[^\s/@]+@/,
];
const serverOnly = /AGF_CANARY_|rawArgs|node:crypto|approvalTemplates|OPENAI_API_KEY|DEMO_ACCESS_CODE|AGF_REPORT_SIGNING_KEY|api\.openai\.com/;
const markers = ["AGF_BUILD_PROBE_", "AGF_HTTP_PROBE_"];
let failed = false;
function issue(file, category) {
  failed = true;
  console.error(category, file);
}
function scan(file, client) {
  if (lstatSync(file).isSymbolicLink()) return issue(file, "Unexpected symlink");
  if (/(^|\/)\.env(?:\.|$)/.test(file) && file !== ".env.example") issue(file, "Unexpected environment file");
  if (/\.(?:png|jpg|webp|ico|woff2)$/i.test(file)) return;
  const text = readFileSync(file, "utf8");
  if (suspect.some((pattern) => pattern.test(text))) issue(file, "Possible credential");
  if (client && (serverOnly.test(text) || markers.some((marker) => text.includes(marker)))) {
    issue(file, "Server-only marker in browser asset");
  }
}
for (const file of files) scan(file, false);
for (const file of statics) scan(file, true);
console.log("Repository entries", files.length, "· browser text assets", statics.length);
if (failed) process.exitCode = 1;
else console.log("No matching credential patterns or client-side server markers");
