import { createSelector } from "@reduxjs/toolkit";
import type { RootState } from "../index";
import {
  selectActiveEditTargetImage,
  selectActiveGem,
} from "./conversationSelectors";

export const selectIsImageMode = (state: RootState) =>
  state.composer.activeTool === "create-images";

export const selectIsWebSearchMode = (state: RootState) =>
  state.composer.activeTool === "web-search";

export const selectComposerCanSend = (state: RootState) =>
  state.composer.draft.trim().length > 0;

export const selectIsAnyStreaming = (state: RootState) =>
  state.composer.isStreaming;

export const selectComposerAttachments = (state: RootState) =>
  state.composer.attachments;

export const selectHasComposerAttachments = (state: RootState) =>
  state.composer.attachments.length > 0;

export const selectHasUploadingComposerAttachment = (state: RootState) =>
  state.composer.attachments.some(
    (att) => att.documentUploadStage === "uploading",
  );

export const selectHasNonImageComposerAttachments = (state: RootState) =>
  state.composer.attachments.some(
    (att) => !att.mimeType.startsWith("image/") || !att.previewUrl,
  );

export const selectComposerNonImageAttachments = createSelector(
  [selectComposerAttachments],
  (attachments) =>
    attachments.filter(
      (att) => !att.mimeType.startsWith("image/") || !att.previewUrl,
    ),
);

export const selectHasActiveGem = (state: RootState) =>
  Boolean(selectActiveGem(state));

export const selectHasActiveEditTargetImage = (state: RootState) =>
  Boolean(selectActiveEditTargetImage(state));

export const selectComposerPlaceholderFields = createSelector(
  [
    (state: RootState) => state.composer.composerMode,
    (state: RootState) => state.composer.chatModelId,
    (state: RootState) => state.composer.webSearchMode,
    selectActiveGem,
  ],
  (composerMode, chatModelId, webSearchMode, activeGem) => ({
    composerMode,
    chatModelId,
    webSearchMode,
    activeGemName: activeGem?.name ?? null,
  }),
);
