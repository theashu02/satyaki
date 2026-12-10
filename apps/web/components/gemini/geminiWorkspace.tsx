"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { isImageMessageOrThread } from "@/hooks/compareStreamHelpers";
import { setResponseMode } from "@/store/arenaConfigSlice";
import { setActiveTool } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import {
  selectIsImageMode,
  selectShowActiveChat,
  selectWorkspaceHydrated,
} from "@/store/selectors";
import { enterCreateImageModeThunk } from "@/store/workspaceThunks";
import {
  setActiveCanvas,
  setActiveConversationId,
  setActiveView,
  setCanvasOpen,
  setIsTemporaryMode,
} from "@/store/workspaceUiSlice";
import { Skeleton } from "@repo/ui/skeleton";
import { ChatThread } from "./chatThread";
import { GeminiHeader } from "./geminiHeader";
import { GeminiSidebar } from "./geminiSidebar";
import { HomeWelcome } from "./homeWelcome";
import { PromptComposer } from "./promptComposer";

const CanvasPanel = dynamic(
  () => import("./canvasPanel").then((mod) => mod.CanvasPanel),
  { loading: () => null },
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
      <div className="min-h-0 flex-1 px-4 py-6 sm:px-8">
        <Skeleton className="mx-auto h-64 max-w-230 rounded-3xl" />
      </div>
    ),
  },
);
const LibraryView = dynamic(
  () => import("./views/libraryView").then((mod) => mod.LibraryView),
  {
    loading: () => (
      <div className="min-h-0 flex-1 px-4 py-6 sm:px-8">
        <Skeleton className="mx-auto h-64 max-w-230 rounded-3xl" />
      </div>
    ),
  },
);

type WorkspaceRouteMode = "chat" | "image" | "conversation";

interface GeminiWorkspaceProps {
  routeMode?: WorkspaceRouteMode;
  routeConversationId?: string;
}

export function GeminiWorkspace({
  routeMode = "chat",
  routeConversationId,
}: GeminiWorkspaceProps) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();

  const activeView = useAppSelector((state) => state.workspaceUi.activeView);
  const showActiveChat = useAppSelector(selectShowActiveChat);
  const storeIsImageMode = useAppSelector(selectIsImageMode);
  const isCanvasOpen = useAppSelector(
    (state) => state.workspaceUi.isCanvasOpen,
  );
  const isSearchOpen = useAppSelector(
    (state) => state.workspaceUi.isSearchOpen,
  );
  const hasSettingsOpen = useAppSelector(
    (state) => state.workspaceUi.settingsTab !== null,
  );
  const hydrated = useAppSelector(selectWorkspaceHydrated);
  const conversationExists = useAppSelector((state) =>
    routeConversationId
      ? state.conversations.items.some(
          (conv) => conv.id === routeConversationId,
        )
      : false,
  );

  // Ensure SSR and first paint on /image render with Create Image mode active before effects run.
  const effectiveImageMode = routeMode === "image" || storeIsImageMode;

  // Synchronize route mode with Redux state while preserving sidebar expansion state.
  useEffect(() => {
    const state = store.getState();

    if (routeMode === "image") {
      if (
        state.workspaceUi.activeConversationId !== null ||
        state.workspaceUi.activeView !== "chat" ||
        state.composer.activeTool !== "create-images" ||
        state.arenaConfig.responseMode !== "single"
      ) {
        dispatch(enterCreateImageModeThunk());
      }
      return;
    }

    if (routeMode === "conversation" && routeConversationId) {
      const switchedConversation =
        state.workspaceUi.activeConversationId !== routeConversationId;

      if (switchedConversation) {
        dispatch(setActiveConversationId(routeConversationId));
      }
      if (state.workspaceUi.activeView !== "chat") {
        dispatch(setActiveView("chat"));
      }
      if (state.workspaceUi.isTemporaryMode) {
        dispatch(setIsTemporaryMode(false));
      }

      const targetConv = state.conversations.items.find(
        (conv) => conv.id === routeConversationId,
      );
      if (targetConv) {
        const lastMsg = targetConv.messages[targetConv.messages.length - 1];
        const isImageThread = isImageMessageOrThread(lastMsg);

        if (isImageThread && state.composer.activeTool !== "create-images") {
          dispatch(setResponseMode("single"));
          dispatch(setActiveTool("create-images"));
        } else if (
          switchedConversation &&
          !isImageThread &&
          state.composer.activeTool === "create-images"
        ) {
          dispatch(setActiveTool(null));
        }

        if (switchedConversation) {
          const lastArtifact = [...targetConv.messages]
            .reverse()
            .find((msg) => msg.canvasArtifact)?.canvasArtifact;
          dispatch(setActiveCanvas(lastArtifact ?? null));
          dispatch(setCanvasOpen(false));
        }
      }
      return;
    }

    if (routeMode === "chat") {
      if (
        state.workspaceUi.activeConversationId !== null &&
        !state.workspaceUi.isTemporaryMode
      ) {
        dispatch(setActiveConversationId(null));
        dispatch(setCanvasOpen(false));
        dispatch(setActiveCanvas(null));
      }
      if (
        !state.workspaceUi.isTemporaryMode &&
        state.composer.activeTool === "create-images"
      ) {
        dispatch(setActiveTool(null));
      }
    }
  }, [dispatch, hydrated, routeConversationId, routeMode, store]);

  // Redirect unknown conversation IDs back to home once persisted storage has hydrated.
  useEffect(() => {
    if (
      routeMode === "conversation" &&
      routeConversationId &&
      hydrated &&
      !conversationExists
    ) {
      dispatch(setActiveConversationId(null));
      router.replace("/");
    }
  }, [
    conversationExists,
    dispatch,
    hydrated,
    routeConversationId,
    routeMode,
    router,
  ]);

  const showHeader = routeMode !== "image" || activeView !== "chat";

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-gemini-bg text-gemini-text">
      <GeminiSidebar />

      <div className="flex min-w-0 flex-1 overflow-hidden">
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {showHeader ? <GeminiHeader /> : null}

          {activeView === "library" ||
          activeView === "scheduled" ||
          activeView === "students" ||
          activeView === "notebooks" ? (
            <LibraryView mode={activeView} />
          ) : activeView === "gems" ? (
            <GemsView />
          ) : showActiveChat && routeMode !== "image" ? (
            <>
              <ChatThread />

              <div className="pb-safe relative z-10 shrink-0 bg-gemini-bg px-3 pb-2.5 pt-1 sm:px-6 sm:pb-3.5">
                <div className="mx-auto max-w-165">
                  <PromptComposer
                    menuPlacement="up"
                    imageMode={effectiveImageMode}
                  />
                  <p className="mt-1.5 text-center text-[11px] tracking-wide text-gemini-text-subtle">
                    Satyaki can make mistakes, so double-check it.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <HomeWelcome imageMode={effectiveImageMode} />
          )}
        </main>

        {isCanvasOpen ? <CanvasPanel /> : null}
      </div>

      {isSearchOpen ? <SearchChatsDialog /> : null}
      {hasSettingsOpen ? <SettingsDialog /> : null}
    </div>
  );
}
