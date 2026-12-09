"use client";

import dynamic from "next/dynamic";
import { useWorkspacePersistence } from "@/hooks/useWorkspacePersistence";
import { useWorkspaceShortcuts } from "@/hooks/useWorkspaceShortcuts";
import { useAppSelector } from "@/store/hooks";
import { selectShowActiveChat } from "@/store/selectors";
import { CompareStreamProvider } from "./arena/compareStreamContext";
import { GeminiHeader } from "./geminiHeader";
import { GeminiSidebar } from "./geminiSidebar";
import { HomeWelcome } from "./homeWelcome";
import { PromptComposer } from "./promptComposer";

const CanvasPanel = dynamic(
  () => import("./canvasPanel").then((mod) => mod.CanvasPanel),
  { loading: () => null },
);
const ChatThread = dynamic(
  () => import("./chatThread").then((mod) => mod.ChatThread),
  {
    loading: () => (
      <div
        className="min-h-0 flex-1 animate-pulse px-4 py-6 sm:px-6"
        aria-busy="true"
      />
    ),
  },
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
const GemsView = dynamic(
  () => import("./views/gemsView").then((mod) => mod.GemsView),
  {
    loading: () => (
      <div className="min-h-0 flex-1 animate-pulse px-4 py-6 sm:px-8" />
    ),
  },
);
const LibraryView = dynamic(
  () => import("./views/libraryView").then((mod) => mod.LibraryView),
  {
    loading: () => (
      <div className="min-h-0 flex-1 animate-pulse px-4 py-6 sm:px-8" />
    ),
  },
);

export function GeminiWorkspace() {
  useWorkspacePersistence();
  useWorkspaceShortcuts();

  const activeView = useAppSelector((state) => state.workspaceUi.activeView);
  const showActiveChat = useAppSelector(selectShowActiveChat);
  const isCanvasOpen = useAppSelector((state) => state.workspaceUi.isCanvasOpen);
  const isSearchOpen = useAppSelector((state) => state.workspaceUi.isSearchOpen);
  const hasSettingsOpen = useAppSelector(
    (state) => state.workspaceUi.settingsTab !== null,
  );

  return (
    <CompareStreamProvider>
      <div className="flex h-dvh w-full overflow-hidden bg-gemini-bg text-gemini-text">
        <GeminiSidebar />

        <div className="flex min-w-0 flex-1 overflow-hidden">
          <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <GeminiHeader />

            {activeView === "library" ||
            activeView === "images" ||
            activeView === "scheduled" ||
            activeView === "students" ||
            activeView === "notebooks" ? (
              <LibraryView mode={activeView} />
            ) : activeView === "gems" ? (
              <GemsView />
            ) : showActiveChat ? (
              <>
                <ChatThread />

                <div className="shrink-0 bg-linear-to-t from-gemini-bg via-gemini-bg to-transparent px-4 pb-3 pt-2 sm:px-6 sm:pb-4">
                  <div className="mx-auto max-w-185">
                    <PromptComposer menuPlacement="up" />
                    <p className="mt-2 text-center text-[11px] text-gemini-text-subtle tracking-wider">
                      Satyaki can make mistakes, so double-check it.
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <HomeWelcome />
            )}
          </main>

          {isCanvasOpen ? <CanvasPanel /> : null}
        </div>

        {isSearchOpen ? <SearchChatsDialog /> : null}
        {hasSettingsOpen ? <SettingsDialog /> : null}
      </div>
    </CompareStreamProvider>
  );
}
