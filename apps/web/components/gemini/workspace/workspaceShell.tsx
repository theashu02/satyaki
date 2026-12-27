"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { useSelectedLayoutSegment } from "next/navigation";
import { WORKSPACE_SHELL_STYLES } from "@/css/workspace.styles";
import { useAppSelector } from "@/store/hooks";
import { GeminiSidebar } from "../geminiSidebar";
import { GeminiHeader } from "./geminiHeader";

const CanvasPanel = dynamic(() => import("./canvasPanel").then((mod) => mod.CanvasPanel), {
  loading: () => null,
});
const DocumentPdfPanel = dynamic(
  () => import("../pdf/documentPdfPanel").then((mod) => mod.DocumentPdfPanel),
  { ssr: false, loading: () => null },
);
const SearchChatsDialog = dynamic(
  () => import("../modals/searchChatsDialog").then((mod) => mod.SearchChatsDialog),
  { ssr: false, loading: () => null },
);

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const isCanvasOpen = useAppSelector((state) => state.workspaceUi.isCanvasOpen);
  const isDocumentPdfOpen = useAppSelector((state) => state.pdfWorkspace.isPanelOpen);
  const isSearchOpen = useAppSelector((state) => state.workspaceUi.isSearchOpen);
  const isImageRoute = segment === "image";

  return (
    <div className={WORKSPACE_SHELL_STYLES.root}>
      <GeminiSidebar overlayWhenCollapsed={isImageRoute} />

      <div className={WORKSPACE_SHELL_STYLES.contentRow}>
        <main className={WORKSPACE_SHELL_STYLES.main}>
          {!isImageRoute ? <GeminiHeader /> : null}
          {children}
        </main>

        {isCanvasOpen ? <CanvasPanel /> : null}
        {isDocumentPdfOpen ? <DocumentPdfPanel /> : null}
      </div>

      {isSearchOpen ? <SearchChatsDialog /> : null}
    </div>
  );
}
