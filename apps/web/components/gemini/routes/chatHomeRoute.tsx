"use client";

import { useEffect } from "react";
import { setActiveTool } from "@/store/composerSlice";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import { selectIsAnyStreaming, selectShowActiveChat } from "@/store/selectors";
import { stopStreamingThunk } from "@/store/workspaceThunks";
import {
  setActiveCanvas,
  setActiveConversationId,
  setCanvasOpen,
} from "@/store/workspaceUiSlice";
import { ChatHomeWelcome } from "../chatHomeWelcome";
import { ChatThreadView } from "../chatThreadView";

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
