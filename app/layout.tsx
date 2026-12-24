import type { Metadata } from "next";
import "./globals.css";
import "./workspace.css";

export const metadata: Metadata = {
  title: { default: "AgentGuard Forge", template: "%s · AgentGuard Forge" },
  description: "Explore synthetic AI agent tasks and inspect the security contracts that govern tool calls.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
