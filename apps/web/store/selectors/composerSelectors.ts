import type { RootState } from "../index";

export const selectIsImageMode = (state: RootState) =>
  state.composer.activeTool === "create-images";

export const selectIsWebSearchMode = (state: RootState) =>
  state.composer.activeTool === "web-search";

export const selectComposerCanSend = (state: RootState) =>
  state.composer.draft.trim().length > 0;

export const selectIsAnyStreaming = (state: RootState) =>
  state.chatStream.isStreaming || state.composer.isStreaming;
