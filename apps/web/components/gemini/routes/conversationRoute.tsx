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
    state.conversations.items.some((conv) => conv.id === conversationId),
  );

  useEffect(() => {
    const state = store.getState();
    if (state.workspaceUi.activeConversationId !== conversationId) {
      dispatch(selectConversationThunk(conversationId));
      return;
    }

    const targetConv = state.conversations.items.find(
      (conv) => conv.id === conversationId,
    );
    if (!targetConv) return;

    const lastMsg = targetConv.messages[targetConv.messages.length - 1];
    if (
      isImageMessageOrThread(lastMsg) &&
      state.composer.activeTool !== "create-images"
    ) {
      dispatch(setResponseMode("single"));
      dispatch(setActiveTool("create-images"));
    }

    if (!state.workspaceUi.activeCanvas) {
      const lastArtifact = [...targetConv.messages]
        .reverse()
        .find((msg) => msg.canvasArtifact)?.canvasArtifact;
      if (lastArtifact) {
        dispatch(setActiveCanvas(lastArtifact));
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
