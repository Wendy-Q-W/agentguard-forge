import { serverConfig } from "./model-adapter";

export function liveAvailability() {
  try {
    serverConfig();
    return { enabled: true, requiresCode: !!process.env.DEMO_ACCESS_CODE };
  } catch {
    return { enabled: false, requiresCode: false };
  }
}
