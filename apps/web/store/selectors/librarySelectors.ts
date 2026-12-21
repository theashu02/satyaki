import { createSelector } from "@reduxjs/toolkit";
import type { GeminiCanvasArtifact, GeminiConversation } from "@/common/types";
import type { RootState } from "../index";
import { materializeConversation } from "../slices/conversations";
import {
  selectConversationOrder,
  selectConversationsById,
  selectMessagesById,
} from "./conversationSelectors";

export interface LibraryAssetItem {
  conversationId: string;
  conversationTitle: string;
  artifact?: GeminiCanvasArtifact;
  visualId?: string;
  visualTitle?: string;
  visualPrompt?: string;
  imageUrl?: string;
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
            visualId: msg.generatedImage.id,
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
      const matchedMessage = conv.messageIds.some((msgId) => {
        const msg = messagesById[msgId];
        if (!msg) return false;
        if (msg.content.toLowerCase().includes(normalized)) return true;
        if (msg.generatedImage?.originalPrompt.toLowerCase().includes(normalized)) {
          return true;
        }
        return Boolean(
          msg.generatedImage?.refinedPrompt?.toLowerCase().includes(normalized),
        );
      });
      if (matchedMessage) {
        matches.push(materializeConversation(conv, messagesById));
      }
    }
    return matches;
  },
);
