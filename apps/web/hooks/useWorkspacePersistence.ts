"use client";

import { useEffect, useRef } from "react";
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
import type {
  GeminiConversation,
  GeminiGem,
  GeminiSettings,
} from "@/types/gemini";

export function useWorkspacePersistence(): void {
  const dispatch = useAppDispatch();
  const conversations = useAppSelector(selectConversations);
  const gems = useAppSelector(selectGems);
  const settings = useAppSelector(selectSettings);
  const hydrated = useAppSelector(selectWorkspaceHydrated);
  const isStreaming = useAppSelector(
    (state) => state.composer.isStreaming || state.arenaStream.isStreaming,
  );

  const savedConversationsRef = useRef<GeminiConversation[] | null>(null);
  const savedGemsRef = useRef<GeminiGem[] | null>(null);
  const savedSettingsRef = useRef<GeminiSettings | null>(null);

  useEffect(() => {
    return scheduleIdleTask(() => {
      dispatch(hydrateWorkspaceData(loadPersistedWorkspace()));
    }, 0);
  }, [dispatch]);

  useEffect(() => {
    if (!hydrated) return;
    if (savedConversationsRef.current === null) {
      savedConversationsRef.current = conversations;
      return;
    }
    if (isStreaming || conversations === savedConversationsRef.current) {
      return;
    }

    let cancelIdle: (() => void) | null = null;
    const timerId = window.setTimeout(() => {
      cancelIdle = scheduleIdleTask(() => {
        writeStoredJson(
          STORAGE_KEYS.conversations,
          serializeConversationsForStorage(conversations),
        );
        savedConversationsRef.current = conversations;
      });
    }, 220);

    return () => {
      window.clearTimeout(timerId);
      cancelIdle?.();
    };
  }, [conversations, hydrated, isStreaming]);

  useEffect(() => {
    if (!hydrated) return;
    if (savedGemsRef.current === null) {
      savedGemsRef.current = gems;
      return;
    }
    if (gems === savedGemsRef.current) return;

    return scheduleIdleTask(() => {
      writeStoredJson(STORAGE_KEYS.gems, gems);
      savedGemsRef.current = gems;
    });
  }, [gems, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    if (savedSettingsRef.current === null) {
      savedSettingsRef.current = settings;
      return;
    }
    if (settings === savedSettingsRef.current) return;

    return scheduleIdleTask(() => {
      writeStoredJson(STORAGE_KEYS.settings, settings);
      savedSettingsRef.current = settings;
    });
  }, [settings, hydrated]);
}
