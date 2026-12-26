"use client";

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { ChatStatus } from "ai";
import type { GeminiToolId } from "@/common";
import type {
  LiveMessagesStore,
  LiveThreadMeta,
} from "@/hooks/chat/liveMessagesStore";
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

const ChatStreamActionsContext = createContext<ChatStreamActionsValue | null>(
  null,
);
const ChatStreamStatusContext = createContext<ChatStreamStatusValue | null>(
  null,
);
const LiveMessagesStoreContext = createContext<LiveMessagesStore | null>(null);

export function ChatStreamProvider({ children }: { children: ReactNode }) {
  const {
    liveStore,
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

  return (
    <ChatStreamActionsContext value={actionsValue}>
      <ChatStreamStatusContext value={statusValue}>
        <LiveMessagesStoreContext value={liveStore}>
          {children}
        </LiveMessagesStoreContext>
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

function useLiveMessagesStore(): LiveMessagesStore {
  const store = use(LiveMessagesStoreContext);
  if (!store) {
    throw new Error(
      "Live message hooks must be used inside ChatStreamProvider",
    );
  }
  return store;
}

export function useLiveMessage(
  messageId: string,
): WorkspaceUIMessage | undefined {
  const liveStore = useLiveMessagesStore();
  const subscribe = useCallback(
    (listener: () => void) => liveStore.subscribeMessage(messageId, listener),
    [liveStore, messageId],
  );
  const getSnapshot = useCallback(
    () => liveStore.getMessage(messageId),
    [liveStore, messageId],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => undefined);
}

export function useLiveThreadMeta(): LiveThreadMeta {
  const liveStore = useLiveMessagesStore();
  return useSyncExternalStore(
    liveStore.subscribeMeta,
    liveStore.getMeta,
    liveStore.getMeta,
  );
}

export function useIsLatestLiveMessage(messageId: string): boolean {
  const liveStore = useLiveMessagesStore();
  const getSnapshot = useCallback(
    () => liveStore.getMeta().lastMessageId === messageId,
    [liveStore, messageId],
  );
  return useSyncExternalStore(
    liveStore.subscribeMeta,
    getSnapshot,
    () => false,
  );
}
