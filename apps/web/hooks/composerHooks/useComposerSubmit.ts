"use client";

import { useCallback, type RefObject } from "react";
import { hasSendablePromptText, type GeminiToolId } from "@/common";
import {
  selectHasComposerAttachments,
  selectHasUploadingComposerAttachment,
  setActiveTool,
  setDraft,
  stopStreamingThunk,
} from "@/store";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import { useChatStreamActions } from "@/components/gemini/chat/chatStreamContext";
import type { ComposerTextInputHandle } from "@/components/gemini/composer/composerTextInput";
import { stripMentionsForTool } from "@/common/utils/composerUtils";

export function useComposerSubmit(params: {
  inputHandleRef: RefObject<ComposerTextInputHandle | null>;
  isImageMode: boolean;
  isStreaming: boolean;
  showTemplateChips: boolean;
  getDictationTranscript: () => string;
  cancelDictation: () => void;
  resetLayout: () => void;
  onNotice: (message: string) => void;
  onClearTemplate?: () => void;
}) {
  const {
    inputHandleRef,
    isImageMode,
    isStreaming,
    showTemplateChips,
    getDictationTranscript,
    cancelDictation,
    resetLayout,
    onNotice,
    onClearTemplate,
  } = params;

  const dispatch = useAppDispatch();
  const store = useAppStore();
  const { sendPrompt, stop } = useChatStreamActions();

  const submitDraft = useCallback(
    (rawDraft: string) => {
      if (isStreaming) return;
      const state = store.getState();
      if (selectHasUploadingComposerAttachment(state)) {
        onNotice("Waiting for file upload to finish...");
        return;
      }

      const sendable = hasSendablePromptText(rawDraft);
      const hasAttachments = selectHasComposerAttachments(state);
      const canSubmit = isImageMode ? sendable : sendable || hasAttachments;
      if (!canSubmit) return;

      cancelDictation();
      inputHandleRef.current?.clear();
      resetLayout();
      if (state.composer.draft) {
        dispatch(setDraft(""));
      }
      onClearTemplate?.();
      void sendPrompt(rawDraft, isImageMode ? "create-images" : undefined);
    },
    [
      cancelDictation,
      dispatch,
      inputHandleRef,
      isImageMode,
      isStreaming,
      onClearTemplate,
      onNotice,
      resetLayout,
      sendPrompt,
      store,
    ],
  );

  const handleSendButton = useCallback(() => {
    const bufferedDictation = getDictationTranscript();
    let activePrompt = bufferedDictation;
    if (!activePrompt) {
      activePrompt = showTemplateChips
        ? store.getState().composer.draft
        : (inputHandleRef.current?.getValue() ?? "");
    }
    submitDraft(activePrompt);
  }, [getDictationTranscript, inputHandleRef, showTemplateChips, store, submitDraft]);

  const handleStop = useCallback(() => {
    stop();
    dispatch(stopStreamingThunk());
  }, [dispatch, stop]);

  const handleClearTool = useCallback(
    (toolId: GeminiToolId) => {
      const current = inputHandleRef.current?.getValue() ?? "";
      const stripped = stripMentionsForTool(toolId, current);
      if (stripped !== current) {
        inputHandleRef.current?.setValue(stripped);
      }
      dispatch(setActiveTool(null));
    },
    [dispatch, inputHandleRef],
  );

  return {
    submitDraft,
    handleSendButton,
    handleStop,
    handleClearTool,
  };
}
