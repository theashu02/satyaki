import type { Metadata } from "next";
import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/gemini/workspaceShell";
import { WorkspaceProviders } from "./workspaceProviders";

export const metadata: Metadata = {
  title: "Chat · Satyaki",
  description: "Fast multimodal AI chat, 3-model arena, web search, and Canvas.",
};

export default function AppWorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <WorkspaceProviders>
      <WorkspaceShell>{children}</WorkspaceShell>
    </WorkspaceProviders>
  );
}
