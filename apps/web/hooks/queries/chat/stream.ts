"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CompareEvent, CompareRequest } from "@satyaki/types";
import { postChatStream } from "@/lib/api";
import { queryKeys } from "../keys";
import { parseChatEvent } from "./parseEvent";

export interface ChatRunSummary {
  conversationId: string;
  assistantMessageId: string;
  modelId: string;
  aborted: boolean;
  error?: string;
  completedAt: number;
}

export interface ChatMutationVariables {
  conversationId: string;
  assistantMessageId: string;
  modelId: string;
  payload: CompareRequest;
  signal: AbortSignal;
  onEvent: (event: CompareEvent) => void;
}
export function isAbortError(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  return error instanceof DOMException && error.name === "AbortError";
}

export function useChatStreamMutation() {
  const queryClient = useQueryClient();

  return useMutation<ChatRunSummary, Error, ChatMutationVariables>({
    mutationKey: queryKeys.chat.all,
    mutationFn: async ({
      conversationId,
      assistantMessageId,
      modelId,
      payload,
      signal,
      onEvent,
    }) => {
      try {
        const stream = await postChatStream({ body: payload, signal });
        for await (const rawEvent of stream) {
          if (signal.aborted) {
            return {
              conversationId,
              assistantMessageId,
              modelId,
              aborted: true,
              completedAt: Date.now(),
            };
          }

          onEvent(parseChatEvent(rawEvent));
        }

        return {
          conversationId,
          assistantMessageId,
          modelId,
          aborted: false,
          completedAt: Date.now(),
        };
      } catch (error) {
        if (isAbortError(error, signal)) {
          return {
            conversationId,
            assistantMessageId,
            modelId,
            aborted: true,
            completedAt: Date.now(),
          };
        }
        throw error instanceof Error
          ? error
          : new Error("The chat request failed");
      }
    },
    onSuccess: (summary) => {
      queryClient.setQueryData(queryKeys.chat.lastRun(), summary);
    },
    onError: (error, variables) => {
      queryClient.setQueryData<ChatRunSummary>(queryKeys.chat.lastRun(), {
        conversationId: variables.conversationId,
        assistantMessageId: variables.assistantMessageId,
        modelId: variables.modelId,
        aborted: false,
        error: error.message,
        completedAt: Date.now(),
      });
    },
  });
}
