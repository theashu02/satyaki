"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import { selectIsAnyStreaming, selectShowActiveChat } from "@/store/selectors";
import { setActiveTool } from "@/store/slices/composerSlice";
import {
  setActiveCanvas,
  setActiveConversationId,
  setCanvasOpen,
} from "@/store/slices/workspaceUiSlice";
import { stopStreamingThunk } from "@/store/thunks";
import { ChatHomeWelcome } from "../chatHomeWelcome";

// Lazy-load ChatThreadView on /app so zero-state never ships thread/markdown/image/web-search JS upfront.
const ChatThreadView = dynamic(
  () => import("../chatThreadView").then((mod) => mod.ChatThreadView),
  { loading: () => null },
);

export function ChatHomeRoute() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const showActiveChat = useAppSelector(selectShowActiveChat);

  useEffect(() => {
    const state = store.getState();
    if (state.workspaceUi.isTemporaryMode) return;

    if (state.workspaceUi.activeConversationId !== null) {
      if (selectIsAnyStreaming(state)) {
        dispatch(stopStreamingThunk());
      }
      dispatch(setActiveConversationId(null));
      dispatch(setCanvasOpen(false));
      dispatch(setActiveCanvas(null));
    }

    if (state.composer.activeTool === "create-images") {
      dispatch(setActiveTool(null));
    }
  }, [dispatch, store]);

  return showActiveChat ? <ChatThreadView /> : <ChatHomeWelcome />;
}
