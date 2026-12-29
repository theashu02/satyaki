import type { GeminiGem, GeminiMessage, GeminiSettings } from "@/common/types";

export interface ConversationRecord {
  id: string;
  title: string;
  updatedAt: number;
  pinned: boolean;
  isTemporary: boolean;
  isTask?: boolean;
  isKnowledgeBase?: boolean;
  gemId: string | null;
  messageIds: string[];
}

export interface ConversationsState {
  order: string[];
  byId: Record<string, ConversationRecord>;
  messagesById: Record<string, GeminiMessage>;
  gems: GeminiGem[];
  settings: GeminiSettings;
  hydrated: boolean;
}
