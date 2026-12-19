"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { useSelectedLayoutSegment } from "next/navigation";
import { useAppSelector } from "@/store/hooks";
import { GeminiHeader } from "./geminiHeader";
import { GeminiSidebar } from "./geminiSidebar";

const CanvasPanel = dynamic(
  () => import("./canvasPanel").then((mod) => mod.CanvasPanel),
  { loading: () => null },
);
const DocumentPdfPanel = dynamic(
  () => import("./pdf/documentPdfPanel").then((mod) => mod.DocumentPdfPanel),
  { ssr: false, loading: () => null },
);
const SearchChatsDialog = dynamic(
  () =>
    import("./modals/searchChatsDialog").then((mod) => mod.SearchChatsDialog),
  { ssr: false, loading: () => null },
);
const SettingsDialog = dynamic(
  () => import("./modals/settingsDialog").then((mod) => mod.SettingsDialog),
  { ssr: false, loading: () => null },
);

/*
 * Persistent /app layout chrome. Next.js App Router renders each route page inside
 * `children`, while sidebar, header, canvas, and modals stay mounted seamlessly.
 */
export function WorkspaceShell({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const isCanvasOpen = useAppSelector(
    (state) => state.workspaceUi.isCanvasOpen,
  );
  const isDocumentPdfOpen = useAppSelector(
    (state) => state.pdfWorkspace.isPanelOpen,
  );
  const isSearchOpen = useAppSelector(
    (state) => state.workspaceUi.isSearchOpen,
  );
  const hasSettingsOpen = useAppSelector(
    (state) => state.workspaceUi.settingsTab !== null,
  );

  const isImageRoute = segment === "image";
  const showHeader = !isImageRoute;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-gemini-bg text-gemini-text">
      <GeminiSidebar overlayWhenCollapsed={isImageRoute} />

      <div className="flex min-w-0 flex-1 overflow-hidden">
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {showHeader ? <GeminiHeader /> : null}
          {children}
        </main>

        {isCanvasOpen ? <CanvasPanel /> : null}
        {isDocumentPdfOpen ? <DocumentPdfPanel /> : null}
      </div>

      {isSearchOpen ? <SearchChatsDialog /> : null}
      {hasSettingsOpen ? <SettingsDialog /> : null}
    </div>
  );
}
