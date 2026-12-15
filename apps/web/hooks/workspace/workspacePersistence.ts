import type { GeminiGem, GeminiMessage, GeminiSettings } from "@/common/types";
import { scheduleIdleTask } from "@/common/utils/async";
import {
  serializeConversationsForStorage,
  STORAGE_KEYS,
  writeStoredJson,
} from "@/common/utils/storage";
import type { AppStore } from "@/store";
import {
  materializeConversations,
  type ConversationRecord,
} from "@/store/slices/conversations";

function createIdleJsonWriter<T>(storageKey: string) {
  let lastReference: T | null = null;
  let cancelIdle: (() => void) | null = null;
  let pending = false;

  const flush = () => {
    cancelIdle?.();
    cancelIdle = null;
    if (!pending) return;
    pending = false;
    writeStoredJson(storageKey, lastReference);
  };

  return {
    sync(nextValue: T) {
      if (lastReference === null) {
        lastReference = nextValue;
        return;
      }
      if (nextValue === lastReference) return;
      lastReference = nextValue;
      pending = true;
      cancelIdle?.();
      cancelIdle = scheduleIdleTask(() => {
        cancelIdle = null;
        flush();
      });
    },
    flush,
  };
}

/** Subscribe outside React so token deltas never render the provider tree. */
export function subscribeWorkspacePersistence(store: AppStore): () => void {
  let savedOrder: string[] | null = null;
  let savedById: Record<string, ConversationRecord> | null = null;
  let savedMessagesById: Record<string, GeminiMessage> | null = null;
  let convTimerId: number | null = null;
  let cancelConvIdle: (() => void) | null = null;
  let hasPendingConvWrite = false;

  const gemsWriter = createIdleJsonWriter<GeminiGem[]>(STORAGE_KEYS.gems);
  const settingsWriter = createIdleJsonWriter<GeminiSettings>(
    STORAGE_KEYS.settings,
  );

  const clearPendingConversationTimers = () => {
    if (convTimerId !== null) {
      window.clearTimeout(convTimerId);
      convTimerId = null;
    }
    cancelConvIdle?.();
    cancelConvIdle = null;
  };

  const writeCurrentConversations = () => {
    const { order, byId, messagesById } = store.getState().conversations;
    writeStoredJson(
      STORAGE_KEYS.conversations,
      serializeConversationsForStorage(
        materializeConversations({ order, byId, messagesById }),
      ),
    );
    savedOrder = order;
    savedById = byId;
    savedMessagesById = messagesById;
    hasPendingConvWrite = false;
  };

  const flushConversationsNow = () => {
    clearPendingConversationTimers();
    const { hydrated, order, byId, messagesById } =
      store.getState().conversations;
    if (!hydrated || !Array.isArray(order) || !byId || !messagesById) return;
    if (
      order === savedOrder &&
      byId === savedById &&
      messagesById === savedMessagesById &&
      !hasPendingConvWrite
    ) {
      return;
    }
    writeCurrentConversations();
  };

  const scheduleConversationWrite = (
    order: string[],
    byId: Record<string, ConversationRecord>,
    messagesById: Record<string, GeminiMessage>,
  ) => {
    hasPendingConvWrite = true;
    clearPendingConversationTimers();
    convTimerId = window.setTimeout(() => {
      convTimerId = null;
      cancelConvIdle = scheduleIdleTask(() => {
        cancelConvIdle = null;
        writeCurrentConversations();
      });
    }, 220);
    savedOrder = order;
    savedById = byId;
    savedMessagesById = messagesById;
  };

  const syncFromStore = () => {
    const state = store.getState();
    const { hydrated, order, byId, messagesById, gems, settings } =
      state.conversations;
    if (!hydrated || !Array.isArray(order) || !byId || !messagesById) return;

    const isStreaming =
      state.composer.isStreaming || state.chatStream.isStreaming;
    if (isStreaming) {
      // A turn is added before its stream starts. Do not serialize that queued
      // snapshot mid-stream; resume the pending write when the stream settles.
      clearPendingConversationTimers();
    }

    if (savedOrder === null) {
      savedOrder = order;
      savedById = byId;
      savedMessagesById = messagesById;
    } else if (
      !isStreaming &&
      (order !== savedOrder ||
        byId !== savedById ||
        messagesById !== savedMessagesById ||
        (hasPendingConvWrite &&
          convTimerId === null &&
          cancelConvIdle === null))
    ) {
      scheduleConversationWrite(order, byId, messagesById);
    }

    gemsWriter.sync(gems);
    settingsWriter.sync(settings);
  };

  const flushAll = () => {
    // Streaming edits may be dirty without ever scheduling a debounced write.
    flushConversationsNow();
    gemsWriter.flush();
    settingsWriter.flush();
  };

  syncFromStore();
  const unsubscribe = store.subscribe(syncFromStore);
  window.addEventListener("pagehide", flushAll);

  return () => {
    unsubscribe();
    window.removeEventListener("pagehide", flushAll);
    flushAll();
  };
}
