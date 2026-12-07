"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useCompareStream } from "@/hooks/useCompareStream";
import type { GeminiToolId } from "@/types/gemini";

interface CompareStreamContextValue {
  sendPrompt: (
    overridePrompt?: string,
    overrideTool?: GeminiToolId | null,
  ) => Promise<void>;
  stop: () => void;
  editUserMessage: (messageId: string, newContent: string) => Promise<void>;
  regenerateAssistantMessage: (assistantMessageId: string) => Promise<void>;
}

const CompareStreamContext = createContext<CompareStreamContextValue | null>(
  null,
);

export function CompareStreamProvider({ children }: { children: ReactNode }) {
  const { sendPrompt, stop, editUserMessage, regenerateAssistantMessage } =
    useCompareStream();

  return (
    <CompareStreamContext.Provider
      value={{
        sendPrompt,
        stop,
        editUserMessage,
        regenerateAssistantMessage,
      }}
    >
      {children}
    </CompareStreamContext.Provider>
  );
}

export function useCompareStreamActions(): CompareStreamContextValue {
  const ctx = useContext(CompareStreamContext);
  if (!ctx) {
    throw new Error(
      "useCompareStreamActions must be used inside CompareStreamProvider",
    );
  }
  return ctx;
}
