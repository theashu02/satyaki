"use client";

import { useEffect } from "react";
import { scheduleIdleTask } from "@/lib/gemini/asyncUtils";
import {
  loadPersistedWorkspace,
  serializeConversationsForStorage,
  STORAGE_KEYS,
  writeStoredJson,
} from "@/lib/gemini/workspaceStorage";
import {
  hydrateWorkspaceData,
  materializeConversations,
  type ConversationRecord,
} from "@/store/conversationsSlice";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import type { GeminiGem, GeminiMessage, GeminiSettings } from "@/types/gemini";

function createIdleJsonWriter<T>(storageKey: string) {
  let lastReference: T | null = null;
  let cancelIdle: (() => void) | null = null;

  return {
    sync(nextValue: T) {
      if (lastReference === null) {
        lastReference = nextValue;
        return;
      }
      if (nextValue === lastReference) return;
      lastReference = nextValue;
      cancelIdle?.();
      cancelIdle = scheduleIdleTask(() => {
        cancelIdle = null;
        writeStoredJson(storageKey, nextValue);
      });
    },
    cancel() {
      cancelIdle?.();
      cancelIdle = null;
    },
  };
}

/**
 * Persists conversations, gems, and settings directly via store subscription so
 * streaming tokens and canvas edits never re-render the root provider tree.
 */
export function useWorkspacePersistence(): void {
  const dispatch = useAppDispatch();
  const store = useAppStore();

  useEffect(() => {
    return scheduleIdleTask(() => {
      dispatch(hydrateWorkspaceData(loadPersistedWorkspace()));
    }, 0);
  }, [dispatch]);

  useEffect(() => {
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
      const state = store.getState();
      if (!state.conversations.hydrated) return;
      const { order, byId, messagesById } = state.conversations;
      if (!Array.isArray(order) || !byId || !messagesById) return;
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
        state.composer.isStreaming || state.arenaStream.isStreaming;

      if (savedOrder === null) {
        savedOrder = order;
        savedById = byId;
        savedMessagesById = messagesById;
      } else if (
        !isStreaming &&
        (order !== savedOrder ||
          byId !== savedById ||
          messagesById !== savedMessagesById)
      ) {
        scheduleConversationWrite(order, byId, messagesById);
      }

      gemsWriter.sync(gems);
      settingsWriter.sync(settings);
    };

    syncFromStore();
    const unsubscribe = store.subscribe(syncFromStore);
    const handlePageHide = () => {
      if (hasPendingConvWrite) {
        flushConversationsNow();
      }
    };
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      unsubscribe();
      window.removeEventListener("pagehide", handlePageHide);
      gemsWriter.cancel();
      settingsWriter.cancel();
      if (hasPendingConvWrite) {
        flushConversationsNow();
      } else {
        clearPendingConversationTimers();
      }
    };
  }, [store]);
}
