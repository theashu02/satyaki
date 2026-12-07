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
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  selectConversations,
  selectGems,
  selectSettings,
  selectWorkspaceHydrated,
} from "@/store/selectors";

/**
 * Hydrates saved workspace data from localStorage on idle time and
 * schedules non-blocking persistence writes without stalling UI interactions.
 */
export function useWorkspacePersistence(): void {
  const dispatch = useAppDispatch();
  const conversations = useAppSelector(selectConversations);
  const gems = useAppSelector(selectGems);
  const settings = useAppSelector(selectSettings);
  const hydrated = useAppSelector(selectWorkspaceHydrated);
  const isStreaming = useAppSelector(
    (state) => state.composer.isStreaming || state.arenaStream.isStreaming,
  );

  useEffect(() => {
    return scheduleIdleTask(() => {
      dispatch(hydrateWorkspaceData(loadPersistedWorkspace()));
    }, 0);
  }, [dispatch]);

  useEffect(() => {
    if (!hydrated || isStreaming) return;
    let cancelIdle: (() => void) | null = null;
    const timerId = window.setTimeout(() => {
      cancelIdle = scheduleIdleTask(() => {
        writeStoredJson(
          STORAGE_KEYS.conversations,
          serializeConversationsForStorage(conversations),
        );
      });
    }, 220);

    return () => {
      window.clearTimeout(timerId);
      cancelIdle?.();
    };
  }, [conversations, hydrated, isStreaming]);

  useEffect(() => {
    if (!hydrated) return;
    return scheduleIdleTask(() => {
      writeStoredJson(STORAGE_KEYS.gems, gems);
    });
  }, [gems, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    return scheduleIdleTask(() => {
      writeStoredJson(STORAGE_KEYS.settings, settings);
    });
  }, [settings, hydrated]);
}
