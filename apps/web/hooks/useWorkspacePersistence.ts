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
    let savedGems: GeminiGem[] | null = null;
    let savedSettings: GeminiSettings | null = null;

    let convTimerId: number | null = null;
    let cancelConvIdle: (() => void) | null = null;
    let cancelGemsIdle: (() => void) | null = null;
    let cancelSettingsIdle: (() => void) | null = null;
    let hasPendingConvWrite = false;

    const flushConversationsNow = () => {
      const state = store.getState();
      if (!state.conversations.hydrated) return;
      const current = state.conversations.items;
      if (current === savedConversations && !hasPendingConvWrite) return;
      writeStoredJson(
        STORAGE_KEYS.conversations,
        serializeConversationsForStorage(current),
      );
      savedConversations = current;
      hasPendingConvWrite = false;
    };

    const scheduleConversationWrite = (conversations: GeminiConversation[]) => {
      hasPendingConvWrite = true;
      if (convTimerId !== null) {
        window.clearTimeout(convTimerId);
      }
      cancelConvIdle?.();
      cancelConvIdle = null;

      convTimerId = window.setTimeout(() => {
        convTimerId = null;
        cancelConvIdle = scheduleIdleTask(() => {
          cancelConvIdle = null;
          const latest = store.getState().conversations.items;
          writeStoredJson(
            STORAGE_KEYS.conversations,
            serializeConversationsForStorage(latest),
          );
          savedConversations = latest;
          hasPendingConvWrite = false;
        });
      }, 220);
      savedConversations = conversations;
    };

    const syncFromStore = () => {
      const state = store.getState();
      const { hydrated, items: conversations, gems, settings } = state.conversations;
      if (!hydrated) return;

      const isStreaming =
        state.composer.isStreaming || state.arenaStream.isStreaming;

      if (savedConversations === null) {
        savedConversations = conversations;
      } else if (!isStreaming && conversations !== savedConversations) {
        scheduleConversationWrite(conversations);
      }

      if (savedGems === null) {
        savedGems = gems;
      } else if (gems !== savedGems) {
        const nextGems = gems;
        cancelGemsIdle?.();
        cancelGemsIdle = scheduleIdleTask(() => {
          cancelGemsIdle = null;
          writeStoredJson(STORAGE_KEYS.gems, nextGems);
        });
        savedGems = nextGems;
      }

      if (savedSettings === null) {
        savedSettings = settings;
      } else if (settings !== savedSettings) {
        const nextSettings = settings;
        cancelSettingsIdle?.();
        cancelSettingsIdle = scheduleIdleTask(() => {
          cancelSettingsIdle = null;
          writeStoredJson(STORAGE_KEYS.settings, nextSettings);
        });
        savedSettings = nextSettings;
      }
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
      if (convTimerId !== null) {
        window.clearTimeout(convTimerId);
      }
      cancelConvIdle?.();
      cancelGemsIdle?.();
      cancelSettingsIdle?.();
      if (hasPendingConvWrite) {
        flushConversationsNow();
      }
    };
  }, [store]);
}
