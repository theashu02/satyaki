"use client";

import { useCallback, type MutableRefObject } from "react";
import type { ImageAspectRatio } from "@satyaki/types";
import { isAbortError, useImageGenerateMutation } from "@/hooks/queries";
import {
  applyAssistantImageEvent,
  registerStoreAbortHandler,
  setAssistantImageError,
  setDraft,
  setIsStreaming as setComposerStreaming,
  setUnlinkedEditConversationId,
} from "@/store";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import { getStreamErrorMessage } from "./helpers";

export interface StreamImageIntoMessageParams {
  prompt: string;
  apiPrompt?: string;
  steps?: number;
  aspectRatio?: ImageAspectRatio;
  seed?: number;
  sourceImageName?: string;
  conversationId: string;
  assistantMessageId: string;
}

export function useImageRunner(shared: {
  controllerRef: MutableRefObject<AbortController | null>;
  mountedRef: MutableRefObject<boolean>;
}) {
  const { controllerRef, mountedRef } = shared;
  const dispatch = useAppDispatch();
  const store = useAppStore();

  const {
    mutateAsync: runImageMutation,
    isPending: isImagePending,
    error: imageError,
    reset: resetImageMutation,
  } = useImageGenerateMutation();

  const streamImageIntoMessage = useCallback(
    async (params: StreamImageIntoMessageParams) => {
      const {
        prompt,
        apiPrompt,
        steps = 4,
        aspectRatio,
        seed,
        sourceImageName,
        conversationId,
        assistantMessageId,
      } = params;

      controllerRef.current?.abort();

      const controller = new AbortController();
      controllerRef.current = controller;
      const unregisterAbort = registerStoreAbortHandler(store, () => {
        controller.abort();
      });

      dispatch(setComposerStreaming(true));
      let streamErrored = false;

      try {
        const summary = await runImageMutation({
          conversationId,
          assistantMessageId,
          payload: {
            prompt: apiPrompt ?? prompt,
            steps,
            ...(aspectRatio ? { aspectRatio } : {}),
            ...(typeof seed === "number" ? { seed } : {}),
            ...(sourceImageName ? { sourceImageName } : {}),
          },
          signal: controller.signal,
          onEvent: (event) => {
            if (!controller.signal.aborted && mountedRef.current) {
              if (event.stage === "error") {
                streamErrored = true;
              } else if (event.stage === "complete") {
                dispatch(setUnlinkedEditConversationId(null));
              }
              dispatch(
                applyAssistantImageEvent({
                  conversationId,
                  messageId: assistantMessageId,
                  event,
                  updatedAt: Date.now(),
                }),
              );
            }
          },
        });

        if (summary.error) {
          streamErrored = true;
        }
      } catch (error) {
        if (!isAbortError(error, controller.signal) && mountedRef.current) {
          streamErrored = true;
          dispatch(
            setAssistantImageError({
              conversationId,
              messageId: assistantMessageId,
              message: getStreamErrorMessage(error),
              onlyIfPending: true,
            }),
          );
        }
      } finally {
        unregisterAbort();
        if (mountedRef.current && controllerRef.current === controller) {
          controllerRef.current = null;
          dispatch(setComposerStreaming(false));

          if (controller.signal.aborted) {
            dispatch(
              setAssistantImageError({
                conversationId,
                messageId: assistantMessageId,
                message: "Generation cancelled.",
                onlyIfPending: true,
              }),
            );
          } else if (streamErrored) {
            const latestState = store.getState();
            if (
              latestState.workspaceUi.activeConversationId === conversationId &&
              latestState.composer.draft.trim() === ""
            ) {
              dispatch(setDraft(prompt));
            }
          }
        }
      }
    },
    [controllerRef, dispatch, mountedRef, runImageMutation, store],
  );

  return {
    streamImageIntoMessage,
    isImagePending,
    imageError,
    resetImageMutation,
  };
}
