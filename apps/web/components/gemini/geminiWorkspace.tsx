"use client";

import { useWorkspacePersistence } from "@/hooks/useWorkspacePersistence";
import { useWorkspaceShortcuts } from "@/hooks/useWorkspaceShortcuts";
import { useAppSelector } from "@/store/hooks";
import { selectShowActiveChat } from "@/store/selectors";
import { CompareStreamProvider } from "./arena/compareStreamContext";
import { CanvasPanel } from "./canvasPanel";
import { ChatThread } from "./chatThread";
import { GeminiHeader } from "./geminiHeader";
import { GeminiSidebar } from "./geminiSidebar";
import { HomeWelcome } from "./homeWelcome";
import { SearchChatsDialog } from "./modals/searchChatsDialog";
import { SettingsDialog } from "./modals/settingsDialog";
import { PromptComposer } from "./promptComposer";
import { GemsView } from "./views/gemsView";
import { LibraryView } from "./views/libraryView";

export function GeminiWorkspace() {
  useWorkspacePersistence();
  useWorkspaceShortcuts();

  const activeView = useAppSelector((state) => state.workspaceUi.activeView);
  const showActiveChat = useAppSelector(selectShowActiveChat);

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
                    <p className="mt-2 text-center text-[11px] text-gemini-text-subtle">
                      Gemini can make mistakes, so double-check it.
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <HomeWelcome />
            )}
          </main>

          <CanvasPanel />
        </div>

        <SearchChatsDialog />
        <SettingsDialog />
      </div>
    </CompareStreamProvider>
  );
}
