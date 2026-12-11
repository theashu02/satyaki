import { createSelector } from "@reduxjs/toolkit";
import type {
  GeminiCanvasArtifact,
  GeminiGeneratedImage,
  GeminiMessage,
} from "@/types/gemini";
import type { RootState } from "./index";

export type ChatFilterMode = "all" | "pinned" | "tasks";

interface LibraryAssetItem {
  conversationId: string;
  conversationTitle: string;
  artifact?: GeminiCanvasArtifact;
  visualTitle?: string;
  visualPrompt?: string;
  imageUrl?: string;
}

export const selectConversations = (state: RootState) =>
  state.conversations.items;
export const selectGems = (state: RootState) => state.conversations.gems;
export const selectSettings = (state: RootState) =>
  state.conversations.settings;
export const selectWorkspaceHydrated = (state: RootState) =>
  state.conversations.hydrated;

export const selectIsImageMode = (state: RootState) =>
  state.composer.activeTool === "create-images";
export const selectIsWebSearchMode = (state: RootState) =>
  state.composer.activeTool === "web-search";
export const selectComposerCanSend = (state: RootState) =>
  state.composer.draft.trim().length > 0;
export const selectIsAnyStreaming = (state: RootState) =>
  state.arenaStream.isStreaming || state.composer.isStreaming;

export const selectActiveConversation = createSelector(
  [selectConversations, (state: RootState) => state.workspaceUi.activeConversationId],
  (conversations, activeId) =>
    activeId ? (conversations.find((conv) => conv.id === activeId) ?? null) : null,
);

export const selectActiveConversationHeader = (state: RootState) => {
  const conv = selectActiveConversation(state);
  if (!conv) return null;
  return {
    id: conv.id,
    title: conv.title,
    isTemporary: conv.isTemporary,
    pinned: conv.pinned,
  };
};

export const selectActiveConversationMessageIds = createSelector(
  [selectActiveConversation],
  (conv): string[] => (conv ? conv.messages.map((msg) => msg.id) : []),
);

export const selectMessageById = (
  state: RootState,
  messageId: string,
): GeminiMessage | undefined => {
  const activeId = state.workspaceUi.activeConversationId;
  if (!activeId) return undefined;
  const conv = state.conversations.items.find((item) => item.id === activeId);
  return conv?.messages.find((msg) => msg.id === messageId);
};

const selectLatestGeneratedImage = createSelector(
  [selectActiveConversation],
  (conv): GeminiGeneratedImage | null => {
    if (!conv) return null;
    for (let i = conv.messages.length - 1; i >= 0; i -= 1) {
      const candidate = conv.messages[i]?.generatedImage;
      if (candidate?.stage === "complete" && candidate.imageUrl) {
        return candidate;
      }
    }
    return null;
  },
);

export const selectActiveEditTargetImage = createSelector(
  [
    selectActiveConversation,
    selectLatestGeneratedImage,
    (state: RootState) => state.composer.unlinkedEditConversationId,
    (state: RootState) => state.composer.attachments.length,
  ],
  (conv, latestImage, unlinkedConversationId, attachmentCount) => {
    if (!latestImage || !conv || attachmentCount > 0) return null;
    if (unlinkedConversationId === conv.id) return null;
    return latestImage;
  },
);

export const selectActiveGem = createSelector(
  [
    selectActiveConversation,
    (state: RootState) => state.workspaceUi.activeGemId,
    selectGems,
  ],
  (activeConversation, activeGemId, gems) => {
    const gemId = activeConversation?.gemId ?? activeGemId;
    return gemId ? (gems.find((gem) => gem.id === gemId) ?? null) : null;
  },
);

export const selectHasCanvasInActiveConversation = createSelector(
  [
    (state: RootState) => state.workspaceUi.activeCanvas,
    selectActiveConversation,
  ],
  (activeCanvas, activeConversation) =>
    Boolean(
      activeCanvas ||
        activeConversation?.messages.some((msg) => Boolean(msg.canvasArtifact)),
    ),
);

export const selectShowActiveChat = createSelector(
  [(state: RootState) => state.workspaceUi.activeView, selectActiveConversation],
  (activeView, activeConversation) =>
    activeView === "chat" &&
    activeConversation !== null &&
    activeConversation.messages.length > 0,
);

export interface VisibleConversationSummary {
  id: string;
  title: string;
  pinned: boolean;
}

export function areVisibleConversationListsEqual(
  prev: VisibleConversationSummary[],
  next: VisibleConversationSummary[],
): boolean {
  if (prev === next) return true;
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (!a || !b || a.id !== b.id || a.title !== b.title || a.pinned !== b.pinned) {
      return false;
    }
  }
  return true;
}

export function makeSelectVisibleConversations() {
  return createSelector(
    [selectConversations, (_state: RootState, filter: ChatFilterMode) => filter],
    (conversations, filter): VisibleConversationSummary[] =>
      conversations
        .filter((conv) => !conv.isTemporary)
        .filter((conv) => {
          if (filter === "pinned") return conv.pinned;
          if (filter === "tasks") return Boolean(conv.isTask);
          return true;
        })
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.updatedAt - a.updatedAt;
        })
        .map((conv) => ({
          id: conv.id,
          title: conv.title,
          pinned: conv.pinned,
        })),
  );
}

export const selectLibraryAssets = createSelector(
  [selectConversations],
  (conversations): LibraryAssetItem[] => {
    const items: LibraryAssetItem[] = [];
    for (const conv of conversations) {
      for (const msg of conv.messages) {
        if (msg.canvasArtifact) {
          items.push({
            conversationId: conv.id,
            conversationTitle: conv.title,
            artifact: msg.canvasArtifact,
          });
        }
        if (
          msg.generatedImage?.stage === "complete" &&
          msg.generatedImage.imageUrl
        ) {
          items.push({
            conversationId: conv.id,
            conversationTitle: conv.title,
            visualTitle: msg.generatedImage.originalPrompt,
            visualPrompt:
              msg.generatedImage.refinedPrompt ??
              msg.generatedImage.originalPrompt,
            imageUrl: msg.generatedImage.imageUrl,
          });
        }
      }
    }
    return items;
  },
);

export const selectScheduledConversations = createSelector(
  [selectConversations],
  (conversations) => conversations.filter((conv) => conv.isTask),
);

export const selectSearchMatches = createSelector(
  [selectConversations, (_state: RootState, query: string) => query],
  (conversations, query) => {
    const normalized = query.trim().toLowerCase();
    return conversations
      .filter((conv) => !conv.isTemporary)
      .filter((conv) => {
        if (!normalized) return true;
        if (conv.title.toLowerCase().includes(normalized)) return true;
        return conv.messages.some((msg) =>
          msg.content.toLowerCase().includes(normalized),
        );
      });
  },
);
