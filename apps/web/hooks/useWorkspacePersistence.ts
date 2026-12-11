"use client";

import { useEffect } from "react";
import { scheduleIdleTask } from "@/lib/gemini/asyncUtils";
import {
  loadPersistedWorkspace,
  serializeConversationsForStorage,
  STORAGE_KEYS,
  writeStoredJson,
} from "@/lib/gemini/workspaceStorage";
import { hydrateWorkspaceData } from "@/store/conversationsSlice";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import type {
  GeminiConversation,
  GeminiGem,
  GeminiSettings,
} from "@/types/gemini";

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
    let savedConversations: GeminiConversation[] | null = null;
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

    const writeConversations = (conversations: GeminiConversation[]) => {
      writeStoredJson(
        STORAGE_KEYS.conversations,
        serializeConversationsForStorage(conversations),
      );
      savedConversations = conversations;
      hasPendingConvWrite = false;
    };

    const flushConversationsNow = () => {
      clearPendingConversationTimers();
      const state = store.getState();
      if (!state.conversations.hydrated) return;
      const current = state.conversations.items;
      if (current === savedConversations && !hasPendingConvWrite) return;
      writeConversations(current);
    };

    const scheduleConversationWrite = (conversations: GeminiConversation[]) => {
      hasPendingConvWrite = true;
      clearPendingConversationTimers();

      convTimerId = window.setTimeout(() => {
        convTimerId = null;
        cancelConvIdle = scheduleIdleTask(() => {
          cancelConvIdle = null;
          writeConversations(store.getState().conversations.items);
        });
      }, 220);
      savedConversations = conversations;
    };

    const syncFromStore = () => {
      const state = store.getState();
      const { hydrated, items: conversations, gems, settings } =
        state.conversations;
      if (!hydrated) return;

      const isStreaming =
        state.composer.isStreaming || state.arenaStream.isStreaming;

      if (savedConversations === null) {
        savedConversations = conversations;
      } else if (!isStreaming && conversations !== savedConversations) {
        scheduleConversationWrite(conversations);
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
