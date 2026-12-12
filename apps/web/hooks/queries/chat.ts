"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  CompareEvent,
  CompareRequest,
  McpProviderId,
  ModelUsage,
  PdfErrorCode,
  PdfJobOperation,
  PdfJobState,
  PdfMode,
  WebSearchMode,
  WebSearchSource,
} from "@satyaki/types";
import { postChatStream } from "@/lib/api";
import { queryKeys } from "./keys";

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

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseEventData(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    return parsed;
  } catch {
    throw new TypeError("Chat stream event data was not valid JSON");
  }
}

function parseUsage(value: unknown): ModelUsage {
  if (!isRecord(value)) {
    return { inputTokens: 0, outputTokens: 0 };
  }
  return {
    inputTokens: typeof value.inputTokens === "number" ? value.inputTokens : 0,
    outputTokens:
      typeof value.outputTokens === "number" ? value.outputTokens : 0,
  };
}

function parseStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new TypeError(`${field} must be an array of strings`);
  }
  return value;
}

function normalizeOptionalText(
  value: unknown,
  field: string,
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string") return value;
  throw new TypeError(`search_results source ${field} must be a string`);
}

function normalizePublishedAt(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string") return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  throw new TypeError("search_results source publishedAt must be a string");
}

function parseWebSearchSources(value: unknown): WebSearchSource[] {
  if (!Array.isArray(value)) {
    throw new TypeError("search_results sources must be an array");
  }
  return value.map((item) => {
    if (!isRecord(item) || typeof item.url !== "string") {
      throw new TypeError("search_results source item is malformed");
    }
    const title = normalizeOptionalText(item.title, "title");
    const snippet = normalizeOptionalText(item.snippet, "snippet");
    const publishedAt = normalizePublishedAt(item.publishedAt);
    return {
      url: item.url,
      ...(title !== undefined ? { title } : {}),
      ...(snippet !== undefined ? { snippet } : {}),
      ...(publishedAt !== undefined ? { publishedAt } : {}),
    };
  });
}

function parseWebSearchMode(value: unknown): WebSearchMode | undefined {
  return value === "turbo" ||
    value === "fast" ||
    value === "basic" ||
    value === "advanced"
    ? value
    : undefined;
}

function parseMcpProviderId(value: unknown): McpProviderId {
  switch (value) {
    case "database":
    case "notion":
    case "linear":
    case "slack":
    case "figma":
    case "github":
    case "custom":
      return value;
    default:
      return "custom";
  }
}

export function parseChatEvent(value: unknown): CompareEvent {
  if (!isRecord(value) || typeof value.event !== "string") {
    throw new TypeError("Chat stream returned an invalid event");
  }

  const data = parseEventData(value.data);

  if (value.event === "done") {
    return { event: "done", data: {} };
  }

  if (!isRecord(data)) {
    throw new TypeError(
      `Chat stream event "${value.event}" has invalid data`,
    );
  }

  if (
    value.event === "search_status" &&
    (data.status === "preparing" ||
      data.status === "searching" ||
      data.status === "done" ||
      data.status === "empty" ||
      data.status === "error")
  ) {
    const mode = parseWebSearchMode(data.mode);
    return {
      event: "search_status",
      data: {
        status: data.status,
        queries: parseStringArray(data.queries ?? [], "search_status.queries"),
        ...(typeof data.provider === "string"
          ? { provider: data.provider }
          : {}),
        ...(mode !== undefined ? { mode } : {}),
        ...(typeof data.error === "string" ? { error: data.error } : {}),
      },
    };
  }

  if (
    value.event === "search_results" &&
    typeof data.truncated === "boolean"
  ) {
    const mode = parseWebSearchMode(data.mode);
    return {
      event: "search_results",
      data: {
        queries: parseStringArray(data.queries ?? [], "search_results.queries"),
        sources: parseWebSearchSources(data.sources),
        truncated: data.truncated,
        ...(typeof data.answer === "string" ? { answer: data.answer } : {}),
        ...(typeof data.provider === "string"
          ? { provider: data.provider }
          : {}),
        ...(mode !== undefined ? { mode } : {}),
      },
    };
  }

  if (
    value.event === "mcp_tool_call" &&
    typeof data.modelId === "string" &&
    typeof data.callId === "string" &&
    typeof data.connectorId === "string" &&
    typeof data.connectorName === "string" &&
    typeof data.toolName === "string" &&
    typeof data.publicToolName === "string" &&
    (data.status === "calling" ||
      data.status === "done" ||
      data.status === "error")
  ) {
    return {
      event: "mcp_tool_call",
      data: {
        modelId: data.modelId,
        callId: data.callId,
        connectorId: data.connectorId,
        connectorName: data.connectorName,
        providerId: parseMcpProviderId(data.providerId),
        toolName: data.toolName,
        publicToolName: data.publicToolName,
        status: data.status,
        ...(isRecord(data.args) ? { args: data.args } : {}),
        ...(typeof data.resultPreview === "string"
          ? { resultPreview: data.resultPreview }
          : {}),
        ...(typeof data.error === "string" ? { error: data.error } : {}),
        ...(typeof data.durationMs === "number"
          ? { durationMs: data.durationMs }
          : {}),
      },
    };
  }

  if (
    value.event === "pdf_stage" &&
    typeof data.jobId === "string" &&
    typeof data.operation === "string" &&
    typeof data.stage === "string"
  ) {
    return {
      event: "pdf_stage",
      data: {
        jobId: data.jobId,
        operation: data.operation as PdfJobOperation,
        stage: data.stage as PdfJobState,
        ...(typeof data.artifactId === "string"
          ? { artifactId: data.artifactId }
          : {}),
        ...(typeof data.version === "number" ? { version: data.version } : {}),
        ...(typeof data.title === "string" ? { title: data.title } : {}),
        ...(data.mode === "generated" || data.mode === "uploaded"
          ? { mode: data.mode as PdfMode }
          : {}),
        ...(typeof data.pageCount === "number"
          ? { pageCount: data.pageCount }
          : {}),
        ...(typeof data.unchanged === "boolean"
          ? { unchanged: data.unchanged }
          : {}),
        ...(typeof data.errorCode === "string"
          ? { errorCode: data.errorCode as PdfErrorCode }
          : {}),
        ...(typeof data.errorMessage === "string"
          ? { errorMessage: data.errorMessage }
          : {}),
      },
    };
  }

  if (
    value.event === "model_delta" &&
    typeof data.modelId === "string" &&
    typeof data.delta === "string"
  ) {
    return {
      event: "model_delta",
      data: { modelId: data.modelId, delta: data.delta },
    };
  }

  if (
    value.event === "model_done" &&
    typeof data.modelId === "string" &&
    typeof data.totalMs === "number"
  ) {
    return {
      event: "model_done",
      data: {
        modelId: data.modelId,
        ttftMs: typeof data.ttftMs === "number" ? data.ttftMs : data.totalMs,
        totalMs: data.totalMs,
        usage: parseUsage(data.usage),
      },
    };
  }

  if (
    value.event === "model_error" &&
    typeof data.modelId === "string" &&
    typeof data.error === "string"
  ) {
    return {
      event: "model_error",
      data: { modelId: data.modelId, error: data.error },
    };
  }

  throw new TypeError(`Unsupported or malformed chat event "${value.event}"`);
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
