"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@repo/ui/skeleton";
import { isImageMessageOrThread } from "@/hooks/compareStreamHelpers";
import { APP_ROUTES } from "@/lib/routes";
import { setResponseMode } from "@/store/arenaConfigSlice";
import { setActiveTool } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import { selectWorkspaceHydrated } from "@/store/selectors";
import { selectConversationThunk } from "@/store/workspaceThunks";
import {
  setActiveCanvas,
  setActiveConversationId,
} from "@/store/workspaceUiSlice";
import { ChatThreadView } from "../chatThreadView";

export function ConversationRoute({
  conversationId,
}: {
  conversationId: string;
}) {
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

    const lastMsgId = targetConv.messageIds[targetConv.messageIds.length - 1];
    const lastMsg = lastMsgId
      ? state.conversations.messagesById[lastMsgId]
      : undefined;
    if (
      isImageMessageOrThread(lastMsg) &&
      state.composer.activeTool !== "create-images"
    ) {
      dispatch(setResponseMode("single"));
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

  if (!conversationExists && !hydrated) {
    return (
      <div className="mx-auto flex min-h-0 w-full max-w-177 flex-1 flex-col gap-4 px-4 py-8 sm:px-6">
        <Skeleton className="ml-auto h-12 w-2/3 rounded-3xl" />
        <Skeleton className="h-32 w-full rounded-3xl" />
      </div>
    );
  }

  return <ChatThreadView />;
}
