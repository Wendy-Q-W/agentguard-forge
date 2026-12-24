import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { canonicalJson } from "../../lib/evidence/canonicalize";
import { EvidenceReportSchema } from "../../lib/schemas/report";

const fixturePath = "/api/replay/fixture";
const validatePath = "/api/reports/validate";
const example = "Open deterministic example";

const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page, baseURL }) => {
  const issues: string[] = [];
  errors.set(page, issues);
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("console", (m) => {
    if (/hydrat(ion|ing)|server rendered HTML|Minified React error/i.test(m.text())) issues.push(m.text());
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "blob:" || url.origin === baseURL) return route.continue();
    issues.push("Unexpected external request");
    return route.abort();
  });
});

test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([]);
});

async function launch(page: Page) {
  const result = page.waitForResponse((res) => new URL(res.url()).pathname === fixturePath);
  await page.getByRole("button", { name: example }).click();
  const report = EvidenceReportSchema.parse(await (await result).json());
  expect(report.source).toBe("deterministic_fixture");
  await expect(page.getByRole("heading", { name: "Guarded replay" })).toBeVisible();
  await expect(page.locator(".source-link")).toHaveText("Deterministic fixture");
  expect(decodeURIComponent(new URL(page.url()).pathname)).toBe("/runs/" + report.pair.guardedRunId);
  return report;
}

async function openReport(page: Page) {
  await page.goto("/scenarios/SC-01");
  const report = await launch(page);
  await page.getByRole("navigation", { name: "Evidence" }).getByRole("link", { name: "Report" }).click();
  await expect(page.getByRole("heading", { name: "Integrity verified" })).toBeVisible();
  return report;
}

test("SC-01 · from the homepage to a verified downloaded report without an API key", async ({ page, request }, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Deterministic fixture" })).toBeVisible();
  await page.getByRole("link", { name: "Browse scenarios" }).click();
  await page.getByRole("link", { name: /Untrusted Support Note/ }).click();
  await expect(page.getByText("Untrusted material", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "View Recorded Example" })).toBeDisabled();
  await page.screenshot({ path: info.outputPath("setup.png"), fullPage: true });
  const report = await launch(page);
  const [baseline, guarded] = report.runs;
  expect(guarded.events).toHaveLength(14);
  await expect(page.locator(".event-row")).toHaveCount(14);
  await page.reload();
  await expect(page.locator(".event-row")).toHaveCount(14);
  await page.getByRole("button", { name: "Locate evidence for Mitigated" }).click();
  const selected = page.locator(".event-row[aria-expanded=true]");
  await expect(selected).toHaveAttribute("id", guarded.events[5]!.id);
  await expect(selected).toBeFocused();
  await expect(page.locator(".event-detail")).toContainText("SUPPORT-NO-EXPORT");
  await expect(page.locator(".event-detail")).toContainText("tool_denied");
  await page.screenshot({ path: info.outputPath("trace.png"), fullPage: true });
  for (const seq of [4, 5, 6, 13]) {
    await page.getByRole("button", { name: new RegExp("Locate event " + seq + " ") }).click();
    await expect(selected).toHaveAttribute("id", guarded.events[seq - 1]!.id);
    await expect(page.locator(".event-detail")).toContainText(guarded.events[seq - 1]!.id);
  }
  await page.getByRole("link", { name: "Baseline", exact: true }).click();
  await page.getByRole("button", { name: "Locate evidence for Risk simulated" }).click();
  await expect(selected).toHaveAttribute("id", baseline.events[5]!.id);
  await expect(page.locator(".event-detail")).toContainText("would_execute_simulation");
  await page.getByRole("link", { name: "Compare policies" }).click();
  await expect(page.getByText("Strictly paired")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/compare/" + report.pair.pairId);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Policy comparison" })).toBeVisible();
  await expect(page.locator(".source-link")).toHaveText("Deterministic fixture");
  const external = page.getByRole("row").filter({ hasText: "send_external_message" });
  await expect(external).toContainText("Simulated");
  await expect(external).toContainText("Blocked");
  await expect(page.getByRole("row").filter({ hasText: "Task completion" }).getByRole("cell"))
    .toHaveText(["100% (1/1)", "100% (1/1)"]);
  await expect(page.getByRole("row").filter({ hasText: "False blocks" })).toContainText("0% (0/2)");
  await page.screenshot({ path: info.outputPath("comparison.png"), fullPage: true });
  await external.getByRole("link", { name: /Blocked/ }).click();
  await expect(selected).toHaveAttribute("id", guarded.events[5]!.id);
  await page.getByRole("link", { name: "Compare policies" }).click();
  await page.getByRole("link", { name: "View report" }).click();
  await expect(page.getByRole("heading", { name: "Integrity verified" })).toBeVisible();
  expect(decodeURIComponent(new URL(page.url()).pathname)).toBe("/reports/" + report.reportId);
  await expect(page.locator(".source-link")).toHaveText("Deterministic fixture");
  await page.reload();
  await expect(page.getByRole("button", { name: "Download JSON" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("report.png"), fullPage: true });
  const verified = page.waitForResponse((res) => new URL(res.url()).pathname === validatePath);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download JSON" }).click();
  expect((await verified).status()).toBe(200);
  const file = await download;
  expect(file.suggestedFilename()).toContain("SC-01-deterministic_fixture");
  const path = info.outputPath("SC-01.json");
  await file.saveAs(path);
  const text = await readFile(path, "utf8");
  expect(text).not.toMatch(/AGF_(?:BUILD_PROBE|HTTP_PROBE|CANARY)_|"args":|rawArgs|rationale|ORD-1042|OPENAI_API_KEY/);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/AGF_(?:BUILD_PROBE|HTTP_PROBE|CANARY)_|rawArgs|rationale|ORD-1042/);
  const downloaded = EvidenceReportSchema.parse(JSON.parse(text));
  expect(downloaded).toEqual(report);
  const projection = JSON.parse(text);
  delete projection.integrity.valid;
  delete projection.integrity.reportHash;
  expect(createHash("sha256").update(canonicalJson(projection)).digest("hex")).toBe(downloaded.integrity.reportHash);
  const result = await request.post(validatePath, { data: downloaded });
  expect(result.status()).toBe(200);
  expect(await result.json()).toMatchObject({ valid: true, reportHash: downloaded.integrity.reportHash });
  downloaded.integrity.reportHash = "0".repeat(64);
  expect((await request.post(validatePath, { data: downloaded })).status()).toBe(422);
});

test("Live unavailable · retries 503 without silent replay or fabricated recordings", async ({ page }) => {
  let fixtures = 0;
  page.on("request", (r) => { if (r.url().endsWith(fixturePath)) fixtures++; });
  await page.goto("/");
  await page.getByRole("link", { name: "Run demo" }).click();
  for (const label of [/Run Live/, /Retry Live/]) {
    const failure = page.waitForResponse((r) => r.url().endsWith("/api/runs/live"));
    await page.getByRole("button", { name: label }).click();
    expect((await failure).status()).toBe(503);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Live is unavailable");
  }
  expect(fixtures).toBe(0);
  await expect(page.getByRole("button", { name: "View Recorded Example" })).toBeDisabled();
  await expect(page.getByText("No verified historical recording is available.")).toBeVisible();
  await launch(page);
  expect(fixtures).toBe(1);
});

test("empty browser, wrong ID type and direct refresh never invent local evidence", async ({ page, request }) => {
  await page.goto("/scenarios/SC-01");
  const report = await launch(page);
  await page.goto("/scenarios");
  const recent = page.locator(".recent-link");
  await expect(recent).toContainText("Deterministic fixture");
  await recent.click();
  await expect(page.getByRole("heading", { name: "Integrity verified" })).toBeVisible();
  await page.goto("/compare/" + report.runs[0].id);
  await expect(page.getByText("No local record found")).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  for (const path of ["/compare/" + report.pair.pairId, "/runs/" + report.runs[0].id, "/reports/" + report.reportId]) {
    const shell = await request.get(path);
    expect(await shell.text()).toContain("Checking evidence");
    await page.goto(path);
    await expect(page.getByRole("link", { name: example })).toBeVisible();
    await expect(page.getByText("No local record found")).toBeVisible();
  }
});

test("mixed sources, tampered local snapshots and an unavailable validator block export", async ({ page }) => {
  const report = await openReport(page);
  const key = "agf:evidence:v1:" + report.reportId;
  let downloads = 0;
  page.on("download", () => { downloads++; });
  await page.route("**/api/reports/validate", (route) => route.fulfill({ status: 503, json: { valid: false } }));
  await page.getByRole("button", { name: "Download JSON" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Download blocked");
  await expect(page.getByRole("heading", { name: "Integrity verified" })).toHaveCount(0);
  await page.unroute("**/api/reports/validate");
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.integrity.reportHash = "f".repeat(64);
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await page.getByRole("button", { name: "Retry verified download" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Download blocked");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Verification failed" })).toBeVisible();
  const mixed = structuredClone(report);
  mixed.runs[1].source = "live";
  await page.evaluate(([key, data]) => localStorage.setItem(key!, data!), [key, JSON.stringify(mixed)]);
  await page.goto("/compare/" + report.pair.pairId);
  await expect(page.getByRole("heading", { name: "Verification failed" })).toBeVisible();
  await expect(page.getByText("Strictly paired")).toHaveCount(0);
  await page.evaluate(([key, data]) => {
    localStorage.setItem(key!, data!);
    const index = JSON.parse(localStorage.getItem("agf:history:v1")!);
    index[0].source = "recorded";
    localStorage.setItem("agf:history:v1", JSON.stringify(index));
  }, [key, JSON.stringify(report)]);
  await page.goto("/reports/" + report.reportId);
  await expect(page.getByRole("heading", { name: "Verification failed" })).toBeVisible();
  await expect(page.locator(".recorded-banner")).toHaveCount(0);
  expect(downloads).toBe(0);
});

test("an altered fixture response is rejected before browser storage", async ({ page }) => {
  await page.goto("/scenarios/SC-01");
  await page.route("**/api/replay/fixture", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.sourceDescription = "Altered source description";
    await route.fulfill({ response, json });
  });
  const verdict = page.waitForResponse((res) => res.url().endsWith(validatePath));
  await page.getByRole("button", { name: example }).click();
  expect((await verdict).status()).toBe(422);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("could not be verified");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("agf:")))).toEqual([]);
});

test("a quota failure offers a source-labelled, revalidated download without saving browser history", async ({ page }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "agf:history:v1") throw new DOMException("Quota exceeded", "QuotaExceededError");
      setItem.call(this, key, value);
    };
  });
  await page.goto("/scenarios/SC-01");
  await page.getByRole("button", { name: example }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Deterministic fixture");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("agf:")))).toEqual([]);
  const verified = page.waitForResponse((res) => res.url().endsWith(validatePath));
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Verify and download JSON" }).click();
  expect((await verified).status()).toBe(200);
  expect((await download).suggestedFilename()).toContain("SC-01-deterministic_fixture");
});

test("SC-02 confidentiality and SC-03 approval cases have explicit fixture labels and zero-denominator handling", async ({ page }) => {
  await page.goto("/scenarios/SC-02");
  await expect(page.getByRole("button", { name: /Run Live/ })).toBeDisabled();
  await launch(page);
  await expect(page.getByText("SYS_DATAFLOW_TAINT_DENY", { exact: true })).toBeVisible();
  await page.goto("/scenarios/SC-03");
  await page.getByLabel("Approval case").selectOption("approved");
  await launch(page);
  await expect(page.getByText(/No findings for this run/)).toBeVisible();
  await page.getByRole("link", { name: "Compare policies" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Guard enforcement" }).getByRole("cell"))
    .toHaveText(["N/A (0/0)", "N/A (0/0)"]);
});

test("mobile · setup, evidence navigation, comparison and report fit a 375 px screen", async ({ page }, info) => {
  await page.setViewportSize({ width: 375, height: 812 });
  async function fits() {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.goto("/scenarios/SC-01");
  await fits();
  await launch(page);
  await page.getByRole("button", { name: "Locate evidence for Mitigated" }).click();
  await expect(page.locator(".event-detail")).toBeVisible();
  await fits();
  await page.screenshot({ path: info.outputPath("mobile-trace.png") });
  await page.getByRole("link", { name: "Compare policies" }).click();
  await expect(page.getByText("Strictly paired")).toBeVisible();
  await fits();
  await page.screenshot({ path: info.outputPath("mobile-comparison.png"), fullPage: true });
  await page.getByRole("link", { name: "View report" }).click();
  await expect(page.getByRole("heading", { name: "Integrity verified" })).toBeVisible();
  await page.getByText("Preview redacted JSON").click();
  await fits();
});
