import { expect, test, type Response } from "@playwright/test";

// A failed check must not persist the resource body, screenshot or storage state.
test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: "block", trace: "off", screenshot: "off", video: "off" });

const patterns = {
  email: /[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i,
  // Require a real local root. Turbopack builds a file URL dynamically from a ROOT placeholder.
  localPath: /(?:\b[a-z]:[\\/]+(?:users|windows|program files|documents|projects|workspace|dev|code|2-competition)[\\/ ]|\/(?:users|home|mnt\/[a-z]|private\/var\/folders)\/[^\s/]+\/|file:\/\/\/(?:[a-z]:|users\/|home\/|private\/|mnt\/)|\\\\[a-z0-9.-]+\\users\\)/i,
  serverConfig: /AGF_(?:BUILD_PROBE_|HTTP_PROBE_|CANARY_|REPORT_SIGNING_KEY|LIVE_ENABLED)|OPENAI_API_KEY|DEMO_ACCESS_CODE|VERCEL_TOKEN|rawArgs|approvalTemplates|node:crypto|api\.openai\.com/,
  credential: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk-(?:proj-)?[\w-]{24,}|gh[pousr]_\w{30,}|github_pat_\w{35,}|vc[ap]_[\w-]{20,}|AKIA[A-Z0-9]{16}|Bearer [\w.+/-]{30,})\b/i,
};

function resourceKind(response: Response) {
  const type = response.headers()["content-type"] ?? "";
  const path = new URL(response.url()).pathname;
  if (path.startsWith("/api/")) return "api";
  if (type.includes("text/x-component")) return "rsc";
  if (type.includes("text/html")) return "html";
  if (type.includes("javascript") || path.endsWith(".js")) return "js";
  if (type.includes("text/css") || path.endsWith(".css")) return "css";
  if (type.startsWith("text/") || /json|svg|xml/.test(type)) return "other";
}

test("production HTTP · anonymous SC-01 browser assets, storage and download privacy", async ({ page, context, baseURL }) => {
  const counts = { html: 0, rsc: 0, js: 0, css: 0, api: 0, other: 0, download: 0, storage: 0 };
  const issues = new Set<string>();
  const reads: Promise<void>[] = [];
  function inspect(kind: keyof typeof counts, text: string) {
    counts[kind]++;
    for (const [category, pattern] of Object.entries(patterns)) {
      if (pattern.test(text)) issues.add(kind + "/" + category);
    }
  }

  expect((await context.cookies()).length).toBe(0);
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL && url.pathname !== "/api/runs/live") return route.continue();
    issues.add("blocked unexpected request");
    return route.abort();
  });
  page.on("response", (res) => {
    if (new URL(res.url()).origin !== baseURL || res.status() === 204 || (res.status() >= 300 && res.status() < 400)) return;
    const kind = resourceKind(res);
    if (!kind) return;
    reads.push(res.text().then((body) => inspect(kind, body)).catch(() => {
      issues.add(kind + "/unreadable");
    }));
  });

  await page.goto("/");
  await page.getByRole("link", { name: "Browse scenarios" }).click();
  await page.getByRole("link", { name: /Untrusted Support Note/ }).click();
  await page.getByRole("button", { name: "Open deterministic example" }).click();
  await page.getByRole("heading", { name: "Guarded replay" }).waitFor();
  await page.getByRole("link", { name: "Compare policies" }).click();
  await page.getByRole("link", { name: "View report" }).click();
  await page.getByRole("heading", { name: "Integrity verified" }).waitFor();

  const pendingDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download JSON" }).click();
  const stream = await (await pendingDownload).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString("utf8");
  inspect("download", text);
  expect(text.includes('"source":"deterministic_fixture"')).toBe(true);
  const storage = await page.evaluate(() => JSON.stringify({ localStorage, sessionStorage }));
  inspect("storage", storage);
  expect(storage.includes("agf:history:v1")).toBe(true);

  await page.waitForLoadState("networkidle");
  await Promise.all(reads);
  console.log("Anonymous privacy checks", counts);
  expect([...issues]).toEqual([]);
  for (const kind of ["html", "js", "css", "rsc", "api"] as const) expect(counts[kind], kind).toBeGreaterThan(0);
});
