import { createSelector } from "@reduxjs/toolkit";
import type {
  GeminiConversation,
  GeminiGeneratedImage,
  GeminiMessage,
} from "@/common/types";
import { isDisplayableWebSearchState } from "@/lib/gemini/webSearchPresentation";
import type { RootState } from "../index";
import {
  materializeConversation,
  materializeConversations,
  type ConversationRecord,
} from "../slices/conversations";

export type ChatFilterMode = "all" | "pinned" | "tasks";

const EMPTY_MESSAGE_IDS: string[] = [];
const EMPTY_ORDER: string[] = [];
const EMPTY_CONVERSATIONS_BY_ID: Record<string, ConversationRecord> = {};
const EMPTY_MESSAGES_BY_ID: Record<string, GeminiMessage> = {};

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

export const selectMessageEffectiveWebSearch = (
  state: RootState,
  messageId: string,
) => {
  if (
    state.chatStream?.activeMessageId === messageId &&
    state.chatStream.webSearch
  ) {
    return state.chatStream.webSearch;
  }
  return selectMessageById(state, messageId)?.webSearch ?? null;
};

export const selectIsWorkspaceSidePanelOpen = (state: RootState): boolean =>
  state.workspaceUi.isCanvasOpen || state.pdfWorkspace.isPanelOpen;

export const selectActiveSourcesMessageId = createSelector(
  [
    selectActiveConversationRecord,
    selectMessagesById,
    (state: RootState) => state.chatStream?.activeMessageId ?? null,
    (state: RootState) => state.chatStream?.webSearch ?? null,
    (state: RootState) => state.workspaceUi.activeSourcesMessageId,
  ],
  (
    record,
    messagesById,
    streamingMessageId,
    streamingWebSearch,
    selectedMessageId,
  ): string | null => {
    if (!record) return null;

    const getEffective = (msgId: string) =>
      streamingMessageId === msgId && streamingWebSearch
        ? streamingWebSearch
        : (messagesById[msgId]?.webSearch ?? null);

    if (selectedMessageId) {
      const selectedEffective = getEffective(selectedMessageId);
      if (
        isDisplayableWebSearchState(selectedEffective) &&
        record.messageIds.includes(selectedMessageId)
      ) {
        return selectedMessageId;
      }
    }

    const lastMessageId = record.messageIds[record.messageIds.length - 1];
    if (
      lastMessageId &&
      lastMessageId === streamingMessageId &&
      isDisplayableWebSearchState(streamingWebSearch)
    ) {
      return lastMessageId;
    }

    for (let i = record.messageIds.length - 1; i >= 0; i -= 1) {
      const msgId = record.messageIds[i];
      if (msgId && isDisplayableWebSearchState(getEffective(msgId))) {
        return msgId;
      }
    }

    return null;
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
