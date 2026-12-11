import { createSelector } from "@reduxjs/toolkit";
import type {
  GeminiCanvasArtifact,
  GeminiConversation,
  GeminiGeneratedImage,
  GeminiMessage,
} from "@/types/gemini";
import {
  materializeConversation,
  materializeConversations,
  type ConversationRecord,
} from "./conversationsSlice";
import type { RootState } from "./index";

export type ChatFilterMode = "all" | "pinned" | "tasks";

const EMPTY_MESSAGE_IDS: string[] = [];
const EMPTY_ORDER: string[] = [];
const EMPTY_CONVERSATIONS_BY_ID: Record<string, ConversationRecord> = {};
const EMPTY_MESSAGES_BY_ID: Record<string, GeminiMessage> = {};

interface LibraryAssetItem {
  conversationId: string;
  conversationTitle: string;
  artifact?: GeminiCanvasArtifact;
  visualTitle?: string;
  visualPrompt?: string;
  imageUrl?: string;
}

export const selectConversationOrder = (state: RootState) =>
  Array.isArray(state.conversations?.order)
    ? state.conversations.order
    : EMPTY_ORDER;
export const selectConversationsById = (state: RootState) =>
  state.conversations?.byId ?? EMPTY_CONVERSATIONS_BY_ID;
export const selectMessagesById = (state: RootState) =>
  state.conversations?.messagesById ?? EMPTY_MESSAGES_BY_ID;

export const selectConversations = createSelector(
  [selectConversationOrder, selectConversationsById, selectMessagesById],
  (order, byId, messagesById): GeminiConversation[] =>
    materializeConversations({ order, byId, messagesById }),
);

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

export const selectActiveConversationRecord = (
  state: RootState,
): ConversationRecord | null => {
  const activeId = state.workspaceUi.activeConversationId;
  if (!activeId) return null;
  return selectConversationsById(state)[activeId] ?? null;
};

export const selectActiveConversation = createSelector(
  [selectActiveConversationRecord, selectMessagesById],
  (record, messagesById): GeminiConversation | null =>
    record ? materializeConversation(record, messagesById) : null,
);

export const selectActiveConversationHeader = createSelector(
  [selectActiveConversationRecord],
  (conv) => {
    if (!conv) return null;
    return {
      id: conv.id,
      title: conv.title,
      isTemporary: conv.isTemporary,
      pinned: conv.pinned,
    };
  },
);

export const selectActiveConversationMessageIds = (
  state: RootState,
): string[] => {
  const record = selectActiveConversationRecord(state);
  return record ? record.messageIds : EMPTY_MESSAGE_IDS;
};

export const selectMessageById = (
  state: RootState,
  messageId: string,
): GeminiMessage | undefined => selectMessagesById(state)[messageId];

const selectLatestGeneratedImage = createSelector(
  [selectActiveConversationRecord, selectMessagesById],
  (record, messagesById): GeminiGeneratedImage | null => {
    if (!record) return null;
    for (let i = record.messageIds.length - 1; i >= 0; i -= 1) {
      const msgId = record.messageIds[i];
      const candidate = msgId ? messagesById[msgId]?.generatedImage : undefined;
      if (candidate?.stage === "complete" && candidate.imageUrl) {
        return candidate;
      }
    }
    return null;
  },
);

export const selectActiveEditTargetImage = createSelector(
  [
    selectActiveConversationRecord,
    selectLatestGeneratedImage,
    (state: RootState) => state.composer.unlinkedEditConversationId,
    (state: RootState) => state.composer.attachments.length,
  ],
  (record, latestImage, unlinkedConversationId, attachmentCount) => {
    if (!latestImage || !record || attachmentCount > 0) return null;
    if (unlinkedConversationId === record.id) return null;
    return latestImage;
  },
);

export const selectActiveGem = createSelector(
  [
    (state: RootState) => selectActiveConversationRecord(state)?.gemId ?? null,
    (state: RootState) => state.workspaceUi.activeGemId,
    selectGems,
  ],
  (conversationGemId, activeGemId, gems) => {
    const gemId = conversationGemId ?? activeGemId;
    return gemId ? (gems.find((gem) => gem.id === gemId) ?? null) : null;
  },
);

export const selectHasCanvasInActiveConversation = createSelector(
  [
    (state: RootState) => state.workspaceUi.activeCanvas,
    selectActiveConversationRecord,
    selectMessagesById,
  ],
  (activeCanvas, record, messagesById) => {
    if (activeCanvas) return true;
    if (!record) return false;
    for (const msgId of record.messageIds) {
      if (messagesById[msgId]?.canvasArtifact) return true;
    }
    return false;
  },
);

export const selectShowActiveChat = (state: RootState): boolean => {
  const record = selectActiveConversationRecord(state);
  return record !== null && record.messageIds.length > 0;
};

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
    if (
      !a ||
      !b ||
      a.id !== b.id ||
      a.title !== b.title ||
      a.pinned !== b.pinned
    ) {
      return false;
    }
  }
  return true;
}

export function makeSelectVisibleConversations() {
  return createSelector(
    [
      selectConversationOrder,
      selectConversationsById,
      (_state: RootState, filter: ChatFilterMode) => filter,
    ],
    (order, byId, filter): VisibleConversationSummary[] => {
      const matched: ConversationRecord[] = [];
      for (const id of order) {
        const conv = byId[id];
        if (!conv || conv.isTemporary) continue;
        if (filter === "pinned" && !conv.pinned) continue;
        if (filter === "tasks" && !conv.isTask) continue;
        matched.push(conv);
      }
      matched.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
      return matched.map((conv) => ({
        id: conv.id,
        title: conv.title,
        pinned: conv.pinned,
      }));
    },
  );
}

export const selectLibraryAssets = createSelector(
  [selectConversationOrder, selectConversationsById, selectMessagesById],
  (order, byId, messagesById): LibraryAssetItem[] => {
    const items: LibraryAssetItem[] = [];
    for (const convId of order) {
      const conv = byId[convId];
      if (!conv) continue;
      for (const msgId of conv.messageIds) {
        const msg = messagesById[msgId];
        if (!msg) continue;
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
  [selectConversationOrder, selectConversationsById, selectMessagesById],
  (order, byId, messagesById): GeminiConversation[] => {
    const result: GeminiConversation[] = [];
    for (const id of order) {
      const conv = byId[id];
      if (conv?.isTask) {
        result.push(materializeConversation(conv, messagesById));
      }
    }
    return result;
  },
);

export const selectSearchMatches = createSelector(
  [
    selectConversationOrder,
    selectConversationsById,
    selectMessagesById,
    (_state: RootState, query: string) => query,
  ],
  (order, byId, messagesById, query): GeminiConversation[] => {
    const normalized = query.trim().toLowerCase();
    const matches: GeminiConversation[] = [];
    for (const id of order) {
      const conv = byId[id];
      if (!conv || conv.isTemporary) continue;
      if (!normalized || conv.title.toLowerCase().includes(normalized)) {
        matches.push(materializeConversation(conv, messagesById));
        continue;
      }
      const matchedMessage = conv.messageIds.some((msgId) =>
        messagesById[msgId]?.content.toLowerCase().includes(normalized),
      );
      if (matchedMessage) {
        matches.push(materializeConversation(conv, messagesById));
      }
    }
    return matches;
  },
);
