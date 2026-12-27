"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import {
  selectIsAnyStreaming,
  selectShowActiveChat,
  setActiveCanvas,
  setActiveConversationId,
  setActiveTool,
  setCanvasOpen,
  stopStreamingThunk,
} from "@/store";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import { ChatHomeWelcome } from "../workspace/chatHomeWelcome";

const ChatThreadView = dynamic(
  () => import("../workspace/chatThreadView").then((mod) => mod.ChatThreadView),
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
