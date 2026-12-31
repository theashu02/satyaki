"use client";

import type { ReactNode } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import { WORKSPACE_SHELL_STYLES } from "@/css/workspace.styles";
import { SatyakiHeader } from "../Header/satyakiHeader";
import { SatyakiSidebar } from "../sidebar/satyakiSidebar";

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const isImageRoute = segment === "image";

  return (
    <div className={WORKSPACE_SHELL_STYLES.root}>
      <SatyakiSidebar overlayWhenCollapsed={isImageRoute} />

      <main className={WORKSPACE_SHELL_STYLES.main}>
        {!isImageRoute ? <SatyakiHeader /> : null}
        {children}
      </main>
    </div>
  );
}
