"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { APP_ROUTES } from "@/common";
import { isImageMessageOrThread } from "@/hooks";
import {
  selectConversationThunk,
  selectWorkspaceHydrated,
  setActiveCanvas,
  setActiveConversationId,
  setActiveTool,
} from "@/store";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";

export function useConversationRouteSync(conversationId: string) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();

  const hydrated = useAppSelector(selectWorkspaceHydrated);
  const conversationExists = useAppSelector((state) =>
    Boolean(state.conversations?.byId?.[conversationId]),
  );

  useEffect(() => {
    const state = store.getState();
    if (state.workspaceUi.activeConversationId !== conversationId) {
      dispatch(selectConversationThunk(conversationId));
      return;
    }

    const targetConv = state.conversations.byId[conversationId];
    if (!targetConv) return;

    const lastMsgId = targetConv.messageIds.at(-1);
    const lastMsg = lastMsgId ? state.conversations.messagesById[lastMsgId] : undefined;
    if (isImageMessageOrThread(lastMsg) && state.composer.activeTool !== "create-images") {
      dispatch(setActiveTool("create-images"));
    }

    if (!state.workspaceUi.activeCanvas) {
      for (let i = targetConv.messageIds.length - 1; i >= 0; i -= 1) {
        const msgId = targetConv.messageIds[i];
        const artifact = msgId
          ? state.conversations.messagesById[msgId]?.canvasArtifact
          : undefined;
        if (artifact) {
          dispatch(setActiveCanvas(artifact));
          break;
        }
      }
    }
  }, [conversationId, dispatch, hydrated, store]);

  useEffect(() => {
    if (hydrated && !conversationExists) {
      dispatch(setActiveConversationId(null));
      router.replace(APP_ROUTES.chat);
    }
  }, [conversationExists, dispatch, hydrated, router]);

  return { showSkeleton: !conversationExists && !hydrated };
}
