"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postImageGenerateStream } from "@/lib/api";
import { isAbortError } from "../chat";
import { queryKeys } from "../keys";
import {
  parseImageStreamChunk,
  type ImageGenerationMutationVariables,
  type ImageGenerationRunSummary,
} from "./streamParser";

export function useImageGenerateMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    ImageGenerationRunSummary,
    Error,
    ImageGenerationMutationVariables
  >({
    mutationKey: queryKeys.images.all,
    mutationFn: async ({
      conversationId,
      assistantMessageId,
      payload,
      signal,
      onEvent,
    }) => {
      let imageUrl: string | undefined;
      let refinedPrompt: string | undefined;
      let terminalError: string | undefined;
      let reachedTerminal = false;

      try {
        const stream = await postImageGenerateStream({
          body: payload,
          signal,
        });

        for await (const rawChunk of stream) {
          if (signal.aborted) {
            return {
              conversationId,
              assistantMessageId,
              prompt: payload.prompt,
              aborted: true,
              imageUrl,
              refinedPrompt,
              completedAt: Date.now(),
            };
          }

          const event = parseImageStreamChunk(rawChunk);
          if (event.stage === "generating") {
            refinedPrompt = event.refinedPrompt;
          } else if (event.stage === "complete") {
            reachedTerminal = true;
            imageUrl = event.imageUrl;
            refinedPrompt = event.refinedPrompt;
          } else if (event.stage === "error") {
            reachedTerminal = true;
            terminalError = event.message;
          }

          onEvent(event);
        }

        if (!reachedTerminal && !signal.aborted) {
          throw new Error("Stream closed before image generation finished.");
        }

        return {
          conversationId,
          assistantMessageId,
          prompt: payload.prompt,
          aborted: false,
          imageUrl,
          refinedPrompt,
          error: terminalError,
          completedAt: Date.now(),
        };
      } catch (error) {
        if (isAbortError(error, signal)) {
          return {
            conversationId,
            assistantMessageId,
            prompt: payload.prompt,
            aborted: true,
            imageUrl,
            refinedPrompt,
            completedAt: Date.now(),
          };
        }
        throw error instanceof Error
          ? error
          : new Error("Failed to generate image.");
      }
    },
    onSuccess: (summary) => {
      queryClient.setQueryData(queryKeys.images.lastRun(), summary);
      if (summary.imageUrl) {
        void queryClient.invalidateQueries({
          queryKey: [...queryKeys.images.all, "list"],
        });
      }
    },
    onError: (error, variables) => {
      queryClient.setQueryData<ImageGenerationRunSummary>(
        queryKeys.images.lastRun(),
        {
          conversationId: variables.conversationId,
          assistantMessageId: variables.assistantMessageId,
          prompt: variables.payload.prompt,
          aborted: false,
          error: error.message,
          completedAt: Date.now(),
        },
      );
    },
  });
}
