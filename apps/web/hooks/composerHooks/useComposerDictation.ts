"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { hasSendablePromptText } from "@/common";
import { useTransientMessage } from "@/common/hooks";
import { useSpeechDictation } from "@/hooks/speech/useSpeechDictation";
import {
  clearDictationTranscript,
  commitDictationTranscript,
  setDictationTranscript,
} from "@/store/slices/composerSlice";
import { useAppDispatch, useAppSelector, useAppStore } from "@/store/hooks";
import type { ComposerTextInputHandle } from "@/components/gemini/composer/composerTextInput";

export function useComposerDictation({
  inputHandleRef,
  textareaRef,
  activeConversationId,
  isImageMode,
  isStreaming,
  onStart,
}: {
  inputHandleRef: RefObject<ComposerTextInputHandle | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  activeConversationId: string | null;
  isImageMode: boolean;
  isStreaming: boolean;
  onStart: () => void;
}) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const hasDictationDraft = useAppSelector((state) =>
    hasSendablePromptText(state.composer.dictationTranscript),
  );
  const {
    message: speechToast,
    show: showSpeechToast,
    clear: clearSpeechToast,
  } = useTransientMessage(4500);
  const focusFrameRef = useRef<number | null>(null);
  const focusInputNextFrame = useCallback(() => {
    if (focusFrameRef.current !== null) cancelAnimationFrame(focusFrameRef.current);
    focusFrameRef.current = requestAnimationFrame(() => {
      focusFrameRef.current = null;
      textareaRef.current?.focus();
    });
  }, [textareaRef]);

  useEffect(
    () => () => {
      if (focusFrameRef.current !== null) cancelAnimationFrame(focusFrameRef.current);
    },
    [],
  );

  const { phase, isListening, subscribeSpeechLevel, stopDictation, toggleDictation } =
    useSpeechDictation({
      lang: "en-US",
      getCurrentValue: useCallback(
        () => inputHandleRef.current?.getValue() ?? store.getState().composer.draft,
        [inputHandleRef, store],
      ),
      onStart: useCallback(() => {
        onStart();
        dispatch(clearDictationTranscript());
      }, [dispatch, onStart]),
      onTranscript: useCallback(
        (value: string) => {
          dispatch(setDictationTranscript(value));
        },
        [dispatch],
      ),
      onStop: useCallback(() => {
        dispatch(commitDictationTranscript());
        focusInputNextFrame();
      }, [dispatch, focusInputNextFrame]),
      onUnsupported: showSpeechToast,
    });

  const cancelDictation = useCallback(() => {
    stopDictation({ commit: false });
    dispatch(clearDictationTranscript());
  }, [dispatch, stopDictation]);

  useEffect(() => cancelDictation, [activeConversationId, isImageMode, cancelDictation]);
  useEffect(() => {
    if (isStreaming) cancelDictation();
  }, [isStreaming, cancelDictation]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || isStreaming) return;
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "d") {
        event.preventDefault();
        toggleDictation();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [isStreaming, toggleDictation]);

  const getDictationTranscript = useCallback(
    () => (isListening ? store.getState().composer.dictationTranscript : ""),
    [isListening, store],
  );

  return {
    phase,
    isListening,
    subscribeSpeechLevel,
    toggleDictation,
    cancelDictation,
    hasDictationDraft,
    getDictationTranscript,
    speechToast,
    clearSpeechToast,
    focusInputNextFrame,
  };
}
