import type { GeminiConversation, GeminiMessage } from "@/common/types";
import type { ConversationRecord, ConversationsState } from "./types";

export function normalizeConversations(conversations: GeminiConversation[]): {
  order: string[];
  byId: Record<string, ConversationRecord>;
  messagesById: Record<string, GeminiMessage>;
} {
  const order: string[] = [];
  const byId: Record<string, ConversationRecord> = {};
  const messagesById: Record<string, GeminiMessage> = {};

  for (const conv of conversations) {
    if (byId[conv.id]) continue;
    order.push(conv.id);
    const messageIds: string[] = [];
    for (const msg of conv.messages) {
      messageIds.push(msg.id);
      messagesById[msg.id] = msg;
    }
    byId[conv.id] = {
      id: conv.id,
      title: conv.title,
      updatedAt: conv.updatedAt,
      pinned: conv.pinned,
      isTemporary: conv.isTemporary,
      isTask: conv.isTask,
      isKnowledgeBase: conv.isKnowledgeBase,
      gemId: conv.gemId,
      messageIds,
    };
  }

  return { order, byId, messagesById };
}

export function materializeConversation(
  record: ConversationRecord,
  messagesById: Record<string, GeminiMessage>,
): GeminiConversation {
  const messages: GeminiMessage[] = [];
  for (const id of record.messageIds) {
    const msg = messagesById[id];
    if (msg) messages.push(msg);
  }
  return {
    id: record.id,
    title: record.title,
    updatedAt: record.updatedAt,
    pinned: record.pinned,
    isTemporary: record.isTemporary,
    isTask: record.isTask,
    isKnowledgeBase: record.isKnowledgeBase,
    gemId: record.gemId,
    messages,
  };
}

export function materializeConversations(
  state: Pick<ConversationsState, "order" | "byId" | "messagesById">,
): GeminiConversation[] {
  const result: GeminiConversation[] = [];
  for (const id of state.order) {
    const record = state.byId[id];
    if (record) {
      result.push(materializeConversation(record, state.messagesById));
    }
  }
  return result;
}

export function removeConversationById(state: ConversationsState, id: string): void {
  const record = state.byId[id];
  if (!record) return;
  for (const msgId of record.messageIds) {
    delete state.messagesById[msgId];
  }
  delete state.byId[id];
  state.order = state.order.filter((existingId) => existingId !== id);
}

export function removeConversationsByIds(
  state: ConversationsState,
  ids: ReadonlySet<string>,
): void {
  if (ids.size === 0) return;
  for (const id of ids) {
    const record = state.byId[id];
    if (!record) continue;
    for (const msgId of record.messageIds) {
      delete state.messagesById[msgId];
    }
    delete state.byId[id];
  }
  state.order = state.order.filter((existingId) => !ids.has(existingId));
}
