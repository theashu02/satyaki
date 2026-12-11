"use client";

import { useEffect } from "react";
import { ImageHomeWelcome } from "@/components/images/imageHomeWelcome";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import { enterCreateImageModeThunk } from "@/store/workspaceThunks";

export function ImageStudioRoute() {
  const dispatch = useAppDispatch();
  const store = useAppStore();

  useEffect(() => {
    const state = store.getState();
    if (
      state.workspaceUi.activeConversationId !== null ||
      state.workspaceUi.isTemporaryMode ||
      state.composer.activeTool !== "create-images" ||
      state.arenaConfig.responseMode !== "single"
    ) {
      dispatch(enterCreateImageModeThunk());
    }
  }, [dispatch, store]);

  return <ImageHomeWelcome />;
}
