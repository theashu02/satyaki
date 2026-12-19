"use client";

import { Suspense, useEffect } from "react";
import type { ImageTemplatesResponse } from "@satyaki/types/image-templates";
import { ImageHomeWelcome } from "@/components/images/imageHomeWelcome";
import { enterCreateImageModeThunk } from "@/store";
import { useAppDispatch, useAppStore } from "@/store/hooks";

export function ImageStudioRoute({
  initialTemplates,
}: {
  initialTemplates: ImageTemplatesResponse;
}) {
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

  return (
    <Suspense fallback={<div className="min-h-0 flex-1 bg-gemini-bg" />}>
      <ImageHomeWelcome initialTemplates={initialTemplates} />
    </Suspense>
  );
}
