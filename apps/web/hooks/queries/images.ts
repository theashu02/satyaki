"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  GenerateImageRequest,
  ImageEditRequest,
  ImageEditResponse,
  ImageStreamEvent,
} from "@satyaki/types";
import { postImageEdit, postImageGenerateStream } from "@/lib/api";
import { isAbortError, isRecord } from "./compare";
import { queryKeys } from "./keys";

export interface ImageGenerationRunSummary {
  conversationId: string;
  assistantMessageId: string;
  prompt: string;
  aborted: boolean;
  imageUrl?: string;
  refinedPrompt?: string;
  error?: string;
  completedAt: number;
}

export interface ImageGenerationMutationVariables {
  conversationId: string;
  assistantMessageId: string;
  payload: GenerateImageRequest;
  signal: AbortSignal;
  onEvent: (event: ImageStreamEvent) => void;
}

function unwrapEventPayload(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  if ("data" in raw && isRecord(raw.data) && "stage" in raw.data) {
    return raw.data;
  }
  if ("data" in raw && typeof raw.data === "string") {
    try {
      return JSON.parse(raw.data);
    } catch {
      return raw.data;
    }
  }
  return raw;
}

export function parseImageStreamChunk(rawChunk: unknown): ImageStreamEvent {
  const candidate = unwrapEventPayload(rawChunk);
  if (!isRecord(candidate) || typeof candidate.id !== "string") {
    throw new TypeError("Image stream returned an invalid event frame.");
  }

  switch (candidate.stage) {
    case "refining":
      return { stage: "refining", id: candidate.id };
    case "generating":
      if (typeof candidate.refinedPrompt === "string") {
        return {
          stage: "generating",
          id: candidate.id,
          refinedPrompt: candidate.refinedPrompt,
        };
      }
      break;
    case "uploading":
      return { stage: "uploading", id: candidate.id };
    case "complete":
      if (
        typeof candidate.imageUrl === "string" &&
        typeof candidate.key === "string" &&
        typeof candidate.originalPrompt === "string" &&
        typeof candidate.refinedPrompt === "string"
      ) {
        return {
          stage: "complete",
          id: candidate.id,
          imageUrl: candidate.imageUrl,
          key: candidate.key,
          originalPrompt: candidate.originalPrompt,
          refinedPrompt: candidate.refinedPrompt,
        };
      }
      break;
    case "error":
      if (typeof candidate.message === "string") {
        return {
          stage: "error",
          id: candidate.id,
          message: candidate.message,
        };
      }
      break;
  }

  throw new TypeError(
    `Unsupported or malformed image stream event "${String(candidate.stage)}"`,
  );
}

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
    onSettled: async (_summary, _error, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.health }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.conversation(variables.conversationId),
        }),
      ]);
    },
  });
}

export function useLastImageRunQuery() {
  return useQuery<ImageGenerationRunSummary | null>({
    queryKey: queryKeys.images.lastRun(),
    queryFn: () => null,
    enabled: false,
    initialData: null,
    staleTime: Infinity,
  });
}

export interface ImageEditMutationVariables {
  turnId: string;
  payload: ImageEditRequest;
  signal: AbortSignal;
}

export interface ImageEditRunSummary {
  turnId: string;
  prompt: string;
  aborted: boolean;
  imageUrl?: string;
  interactionId?: string;
  error?: string;
  completedAt: number;
}

export function useImageEditMutation() {
  const queryClient = useQueryClient();

  return useMutation<ImageEditResponse, Error, ImageEditMutationVariables>({
    mutationKey: queryKeys.images.edit,
    mutationFn: async ({ payload, signal }) =>
      postImageEdit({ body: payload, signal }),
    onSuccess: (response, variables) => {
      const resolvedUrl =
        response.imageUrl ??
        (response.base64
          ? `data:${response.mimeType};base64,${response.base64}`
          : undefined);
      queryClient.setQueryData<ImageEditRunSummary>(
        queryKeys.images.lastEditRun(),
        {
          turnId: variables.turnId,
          prompt: variables.payload.prompt,
          aborted: false,
          imageUrl: resolvedUrl,
          interactionId: response.interactionId,
          completedAt: Date.now(),
        },
      );
    },
    onError: (error, variables) => {
      if (isAbortError(error, variables.signal)) return;
      queryClient.setQueryData<ImageEditRunSummary>(
        queryKeys.images.lastEditRun(),
        {
          turnId: variables.turnId,
          prompt: variables.payload.prompt,
          aborted: false,
          error: error.message,
          completedAt: Date.now(),
        },
      );
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.health });
    },
  });
}
