"use client";

import { useEffect } from "react";
import { ImageHomeWelcome } from "@/components/images/imageHomeWelcome";
import { enterCreateImageModeThunk } from "@/store";
import { useAppDispatch, useAppStore } from "@/store/hooks";

export function ImageStudioRoute() {
  const dispatch = useAppDispatch();
  const store = useAppStore();

  useEffect(() => {
    const state = store.getState();
    if (
      state.workspaceUi.activeConversationId !== null ||
      state.workspaceUi.isTemporaryMode ||
      state.composer.activeTool !== "create-images"
    ) {
      dispatch(enterCreateImageModeThunk());
    }
  }, [dispatch, store]);

  return <ImageHomeWelcome />;
}
