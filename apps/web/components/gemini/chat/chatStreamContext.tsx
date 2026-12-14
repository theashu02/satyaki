"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { GeminiToolId } from "@/common/types";
import { useChatStream } from "@/hooks/chat/useChatStream";

interface ChatStreamContextValue {
  sendPrompt: (
    overridePrompt?: string,
    overrideTool?: GeminiToolId | null,
  ) => Promise<void>;
  stop: () => void;
  editUserMessage: (messageId: string, newContent: string) => Promise<void>;
  regenerateAssistantMessage: (assistantMessageId: string) => Promise<void>;
}

const ChatStreamContext = createContext<ChatStreamContextValue | null>(null);

export function ChatStreamProvider({ children }: { children: ReactNode }) {
  const { sendPrompt, stop, editUserMessage, regenerateAssistantMessage } =
    useChatStream();

  const value = useMemo(
    () => ({
      sendPrompt,
      stop,
      editUserMessage,
      regenerateAssistantMessage,
    }),
    [sendPrompt, stop, editUserMessage, regenerateAssistantMessage],
  );

  return (
    <ChatStreamContext.Provider value={value}>
      {children}
    </ChatStreamContext.Provider>
  );
}

export function useChatStreamActions(): ChatStreamContextValue {
  const ctx = useContext(ChatStreamContext);
  if (!ctx) {
    throw new Error(
      "useChatStreamActions must be used inside ChatStreamProvider",
    );
  }
  return ctx;
}
