import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

// Public smoke checks are opt-in and restricted to this demo on Vercel.
const publicDemo = process.env.AGF_PUBLIC_DEMO_URL;
if (publicDemo && !/^https:\/\/agentguard-forge(?:-[a-z0-9-]+)?\.vercel\.app$/.test(publicDemo)) {
  throw new Error("Expected an AgentGuard Forge Vercel deployment origin");
}
const baseURL = publicDemo || "http://127.0.0.1:3219";
const edge = process.platform === "win32" &&
  [process.env["ProgramFiles(x86)"], process.env.ProgramFiles].some((root) =>
    root && existsSync(join(root, "Microsoft", "Edge", "Application", "msedge.exe")),
  );

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  timeout: publicDemo ? 90_000 : 45_000,
  grep: publicDemo ? /SC-01 · from the homepage|production HTTP/ : undefined,
  expect: { timeout: 10_000 },
  retries: 0,
  reporter: "list",
  use: {
    baseURL, browserName: "chromium", ...(edge ? { channel: "msedge" } : {}),
    viewport: { width: 1360, height: 900 }, headless: true,
    trace: "retain-on-failure", screenshot: "only-on-failure",
  },
  webServer: publicDemo ? undefined : {
    command: "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3219",
    env: {
      OPENAI_API_KEY: "", AGF_LIVE_ENABLED: "false", DEMO_ACCESS_CODE: "AGF_HTTP_PROBE_ACCESS",
      AGF_REPORT_SIGNING_KEY: "AGF_HTTP_PROBE_SIGNING", NEXT_TELEMETRY_DISABLED: "1",
    },
    url: baseURL, reuseExistingServer: false, timeout: 45_000,
  },
});
