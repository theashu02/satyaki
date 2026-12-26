"use client";

import { createContext, use, useMemo, type ReactNode } from "react";
import type { ChatStatus } from "ai";
import type { GeminiToolId } from "@/common";
import { useChatStream } from "@/hooks/chat/useChatStream";
import type { WorkspaceUIMessage } from "@/hooks/chat/uiMessageParts";

interface ChatStreamActionsValue {
  sendMessage: ReturnType<typeof useChatStream>["sendMessage"];
  sendPrompt: (
    overridePrompt?: string,
    overrideTool?: GeminiToolId | null,
  ) => Promise<void>;
  stop: () => void;
  editUserMessage: (messageId: string, newContent: string) => Promise<void>;
  regenerateAssistantMessage: (assistantMessageId: string) => Promise<void>;
}

interface ChatStreamStatusValue {
  status: ChatStatus;
  error: Error | undefined;
}

interface ChatStreamMessagesValue {
  messages: WorkspaceUIMessage[];
  messagesById: ReadonlyMap<string, WorkspaceUIMessage>;
  latestMessageId: string | null;
}

const ChatStreamActionsContext = createContext<ChatStreamActionsValue | null>(
  null,
);
const ChatStreamStatusContext = createContext<ChatStreamStatusValue | null>(
  null,
);
const ChatStreamMessagesContext = createContext<ChatStreamMessagesValue | null>(
  null,
);

export function ChatStreamProvider({ children }: { children: ReactNode }) {
  const {
    messages,
    status,
    error,
    sendMessage,
    sendPrompt,
    stop,
    editUserMessage,
    regenerateAssistantMessage,
  } = useChatStream();

  const actionsValue = useMemo<ChatStreamActionsValue>(
    () => ({
      sendMessage,
      sendPrompt,
      stop,
      editUserMessage,
      regenerateAssistantMessage,
    }),
    [
      editUserMessage,
      regenerateAssistantMessage,
      sendMessage,
      sendPrompt,
      stop,
    ],
  );

  const statusValue = useMemo<ChatStreamStatusValue>(
    () => ({ status, error }),
    [error, status],
  );

  const messagesValue = useMemo<ChatStreamMessagesValue>(() => {
    const messagesById = new Map<string, WorkspaceUIMessage>();
    for (const msg of messages) {
      messagesById.set(msg.id, msg);
    }
    return {
      messages,
      messagesById,
      latestMessageId: messages[messages.length - 1]?.id ?? null,
    };
  }, [messages]);

  return (
    <ChatStreamActionsContext value={actionsValue}>
      <ChatStreamStatusContext value={statusValue}>
        <ChatStreamMessagesContext value={messagesValue}>
          {children}
        </ChatStreamMessagesContext>
      </ChatStreamStatusContext>
    </ChatStreamActionsContext>
  );
}

export function useChatStreamActions(): ChatStreamActionsValue {
  const ctx = use(ChatStreamActionsContext);
  if (!ctx) {
    throw new Error(
      "useChatStreamActions must be used inside ChatStreamProvider",
    );
  }
  return ctx;
}

export function useChatStreamStatus(): ChatStreamStatusValue {
  const ctx = use(ChatStreamStatusContext);
  if (!ctx) {
    throw new Error(
      "useChatStreamStatus must be used inside ChatStreamProvider",
    );
  }
  return ctx;
}

export function useChatStreamMessages(): ChatStreamMessagesValue {
  const ctx = use(ChatStreamMessagesContext);
  if (!ctx) {
    throw new Error(
      "useChatStreamMessages must be used inside ChatStreamProvider",
    );
  }
  return ctx;
}
