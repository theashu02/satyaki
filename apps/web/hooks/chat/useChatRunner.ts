"use client";

import { useCallback, type MutableRefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ChatAgentMode, WebSearchMode } from "@satyaki/types";
import { createEntityId } from "@/common/utils/async";
import { isAbortError, useChatStreamMutation } from "@/hooks/queries/chat";
import { queryKeys } from "@/hooks/queries/keys";
import { registerStoreAbortHandler } from "@/store";
import {
  finishStream,
  setDocumentStatus,
  setModelDone,
  setModelError,
  setModelFirstToken,
  setWebSearchResults,
  setWebSearchStatus,
  startStream,
  upsertMcpToolCall,
} from "@/store/slices/chatStreamSlice";
import {
  appendAssistantDelta,
  finalizeAssistantMessage,
  setAssistantDocumentStatus,
  setAssistantWebSearchResults,
  setAssistantWebSearchStatus,
  upsertAssistantDocumentArtifact,
  upsertAssistantMcpToolCall,
} from "@/store/slices/conversations";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import { setActivePdfVersion } from "@/store/slices/pdfWorkspaceSlice";
import {
  createPendingWebSearchState,
  getStreamErrorMessage,
} from "./helpers";

const DELTA_FLUSH_INTERVAL_MS = 32;

export interface StreamIntoMessageParams {
  prompt: string;
  conversationId: string;
  assistantMessageId: string;
  fullPromptForLlm: string;
  modelId: string;
  webSearch?: boolean;
  searchQuery?: string;
  searchMode?: WebSearchMode;
  enabledConnectors?: readonly string[];
  activeArtifactId?: string;
  selectedVersion?: number;
  pdfMode?: boolean;
  agentMode?: ChatAgentMode;
  attachmentIds?: readonly string[];
  requestId?: string;
}

export function useChatRunner(shared: {
  controllerRef: MutableRefObject<AbortController | null>;
  mountedRef: MutableRefObject<boolean>;
}) {
  const { controllerRef, mountedRef } = shared;
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const queryClient = useQueryClient();

  const {
    mutateAsync: runChatMutation,
    isPending: isChatPending,
    error: chatError,
    reset: resetChatMutation,
  } = useChatStreamMutation();

  const streamIntoMessage = useCallback(
    async (params: StreamIntoMessageParams) => {
      const {
        prompt,
        conversationId,
        assistantMessageId,
        fullPromptForLlm,
        modelId,
        webSearch = false,
        searchQuery,
        searchMode = "fast",
        enabledConnectors,
        activeArtifactId,
        selectedVersion,
        pdfMode = false,
        agentMode = "auto",
        attachmentIds,
        requestId,
      } = params;

      controllerRef.current?.abort();

      const controller = new AbortController();
      controllerRef.current = controller;
      const unregisterAbort = registerStoreAbortHandler(store, () => {
        controller.abort();
      });

      let pendingDelta = "";
      let firstTokenReceived = false;
      let settled = false;
      let accumulated = "";
      let errorMessage: string | null = null;
      let webSearchErrorMessage: string | null = null;
      const startedAt = performance.now();

      const flushPendingDelta = () => {
        if (!pendingDelta) return;
        const delta = pendingDelta;
        pendingDelta = "";
        accumulated += delta;
        dispatch(
          appendAssistantDelta({
            conversationId,
            messageId: assistantMessageId,
            delta,
          }),
        );
      };

      dispatch(
        startStream({
          prompt,
          modelId,
          conversationId,
          messageId: assistantMessageId,
          webSearch: webSearch ? createPendingWebSearchState(searchMode) : null,
        }),
      );

      let flushTimerId: number | null = null;
      let flushRafId: number | null = null;

      const stopFlushScheduler = () => {
        if (flushTimerId !== null) {
          window.clearTimeout(flushTimerId);
          flushTimerId = null;
        }
        if (flushRafId !== null) {
          window.cancelAnimationFrame(flushRafId);
          flushRafId = null;
        }
      };

      const scheduleDeltaFlush = () => {
        if (flushTimerId !== null || flushRafId !== null) return;
        flushTimerId = window.setTimeout(() => {
          flushTimerId = null;
          flushRafId = window.requestAnimationFrame(() => {
            flushRafId = null;
            if (!controller.signal.aborted && mountedRef.current) {
              flushPendingDelta();
            }
          });
        }, DELTA_FLUSH_INTERVAL_MS);
      };

      controller.signal.addEventListener("abort", stopFlushScheduler, {
        once: true,
      });

      try {
        await runChatMutation({
          conversationId,
          assistantMessageId,
          modelId,
          payload: {
            prompt: fullPromptForLlm,
            chatId: conversationId,
            requestId: requestId ?? createEntityId("req"),
            ...(activeArtifactId ? { activeArtifactId } : {}),
            ...(selectedVersion !== undefined ? { selectedVersion } : {}),
            ...(pdfMode ? { pdfMode: true } : {}),
            agentMode,
            ...(attachmentIds && attachmentIds.length > 0
              ? { attachmentIds: [...attachmentIds] }
              : {}),
            model: modelId,
            ...(webSearch
              ? {
                  webSearch: true,
                  searchQuery: searchQuery ?? prompt,
                  searchMode,
                }
              : {}),
            ...(enabledConnectors && enabledConnectors.length > 0
              ? { enabledConnectors: [...enabledConnectors] }
              : {}),
          },
          signal: controller.signal,
          onEvent: (event) => {
            if (controller.signal.aborted || !mountedRef.current) return;

            switch (event.event) {
              case "document_status": {
                dispatch(setDocumentStatus(event.data));
                dispatch(
                  setAssistantDocumentStatus({
                    conversationId,
                    messageId: assistantMessageId,
                    event: event.data,
                  }),
                );
                break;
              }
              case "document_artifact": {
                dispatch(
                  upsertAssistantDocumentArtifact({
                    conversationId,
                    messageId: assistantMessageId,
                    artifact: event.data,
                  }),
                );
                void queryClient.invalidateQueries({
                  queryKey: queryKeys.documents.detail(event.data.documentId),
                });
                const ws = store.getState().pdfWorkspace;
                if (
                  ws.isPanelOpen &&
                  ws.activeDocumentId === event.data.documentId
                ) {
                  dispatch(setActivePdfVersion(event.data.version));
                }
                break;
              }
              case "mcp_tool_call": {
                dispatch(upsertMcpToolCall(event.data));
                dispatch(
                  upsertAssistantMcpToolCall({
                    conversationId,
                    messageId: assistantMessageId,
                    event: event.data,
                  }),
                );
                break;
              }
              case "search_status": {
                if (event.data.status === "error") {
                  webSearchErrorMessage =
                    event.data.error ?? "Web search failed.";
                }
                dispatch(setWebSearchStatus(event.data));
                dispatch(
                  setAssistantWebSearchStatus({
                    conversationId,
                    messageId: assistantMessageId,
                    ...event.data,
                  }),
                );
                break;
              }
              case "search_results": {
                dispatch(setWebSearchResults(event.data));
                dispatch(
                  setAssistantWebSearchResults({
                    conversationId,
                    messageId: assistantMessageId,
                    data: event.data,
                  }),
                );
                break;
              }
              case "model_delta": {
                const isFirst = !firstTokenReceived;
                if (isFirst) {
                  firstTokenReceived = true;
                  dispatch(
                    setModelFirstToken({
                      ttftMs: performance.now() - startedAt,
                    }),
                  );
                }
                pendingDelta += event.data.delta;
                if (isFirst) {
                  flushPendingDelta();
                } else {
                  scheduleDeltaFlush();
                }
                break;
              }
              case "model_done": {
                settled = true;
                flushPendingDelta();
                dispatch(
                  setModelDone({
                    ttftMs: event.data.ttftMs,
                    totalMs: event.data.totalMs,
                    usage: event.data.usage,
                  }),
                );
                break;
              }
              case "model_error":
                settled = true;
                flushPendingDelta();
                errorMessage = event.data.error;
                dispatch(setModelError({ error: event.data.error }));
                break;
              case "done":
                dispatch(finishStream());
                break;
            }
          },
        });
      } catch (error) {
        if (!isAbortError(error, controller.signal) && mountedRef.current) {
          const message = getStreamErrorMessage(error);
          flushPendingDelta();
          if (webSearch && !webSearchErrorMessage) {
            const currentSearchStatus =
              store.getState().chatStream.webSearch?.status;
            if (
              currentSearchStatus === "preparing" ||
              currentSearchStatus === "searching"
            ) {
              webSearchErrorMessage = message;
              dispatch(setWebSearchStatus({ status: "error", error: message }));
              dispatch(
                setAssistantWebSearchStatus({
                  conversationId,
                  messageId: assistantMessageId,
                  status: "error",
                  error: message,
                }),
              );
            }
          }
          errorMessage = message;
          if (!settled) {
            dispatch(setModelError({ error: message }));
          }
        }
      } finally {
        controller.signal.removeEventListener("abort", stopFlushScheduler);
        unregisterAbort();
        stopFlushScheduler();

        if (mountedRef.current && controllerRef.current === controller) {
          controllerRef.current = null;
          const preFinishState = store.getState();
          const streamMatchesTurn =
            preFinishState.chatStream.activeMessageId === assistantMessageId;

          if (!controller.signal.aborted) {
            flushPendingDelta();
          }
          dispatch(finishStream());

          if (streamMatchesTurn) {
            const fallbackContent = accumulated.trim()
              ? undefined
              : webSearchErrorMessage
                ? undefined
                : errorMessage
                  ? `**Request error:** ${errorMessage}`
                  : controller.signal.aborted
                    ? undefined
                    : "Stream stopped before a response completed.";

            dispatch(
              finalizeAssistantMessage({
                conversationId,
                messageId: assistantMessageId,
                finalContent: fallbackContent,
              }),
            );
          }
        }
      }
    },
    [controllerRef, dispatch, mountedRef, queryClient, runChatMutation, store],
  );

  return {
    streamIntoMessage,
    isChatPending,
    chatError,
    resetChatMutation,
  };
}
