import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/satyaki/workspace/workspaceShell";
import { WORKSPACE_SHELL_STYLES } from "@/css/workspace.styles";

export const metadata: Metadata = {
  title: "Chat · Satyaki",
  description:
    "Fast multimodal AI chat with selectable models, web search, MCP connectors, and Canvas.",
};

export default function AppWorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className={WORKSPACE_SHELL_STYLES.root} />}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}
