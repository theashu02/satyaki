import type { McpToolCallEvent } from "@satyaki/types";
import {
  formatSourceHostsPreview,
  formatWebSourceCountLabel,
  type GeminiWebSearchState,
} from "@/common";

export type LiveAssistantStatusPhase =
  | "thinking"
  | "searching"
  | "reading"
  | "tool";

export interface LiveAssistantStatus {
  key: string;
  phase: LiveAssistantStatusPhase;
  label: string;
  detail?: string;
}

export interface ResolveLiveAssistantStatusInput {
  isStreaming: boolean;
  hasContent: boolean;
  isImageMessage?: boolean;
  webSearch?: GeminiWebSearchState | null;
  mcpToolCalls?: readonly McpToolCallEvent[];
}

export function resolveLiveAssistantStatus(
  input: ResolveLiveAssistantStatusInput,
): LiveAssistantStatus | null {
  const {
    isStreaming,
    hasContent,
    isImageMessage = false,
    webSearch,
    mcpToolCalls = [],
  } = input;

  if (!isStreaming || hasContent || isImageMessage) {
    return null;
  }

  if (webSearch) {
    const isScrape = webSearch.provider === "firecrawl";

    if (webSearch.status === "error" || webSearch.status === "cancelled") {
      return null;
    }

    if (webSearch.status === "preparing") {
      return {
        key: isScrape ? "scraping-preparing" : "thinking",
        phase: isScrape ? "searching" : "thinking",
        label: isScrape ? "Scraping website..." : "Thinking...",
      };
    }

    if (webSearch.status === "searching") {
      if (isScrape) {
        const hostPreview = formatSourceHostsPreview(
          webSearch.queries.map((url) => ({ url })),
        );
        return {
          key: `scraping:${hostPreview ?? ""}`,
          phase: "searching",
          label: "Scraping website...",
          ...(hostPreview ? { detail: hostPreview } : {}),
        };
      }

      const activeQuery = webSearch.queries.find((q) => q.trim().length > 0)?.trim();
      const extraCount =
        webSearch.queries.length > 1 ? webSearch.queries.length - 1 : 0;
      const detail = activeQuery
        ? extraCount > 0
          ? `for "${activeQuery}" (+${extraCount} more)`
          : `for "${activeQuery}"`
        : "the web";

      return {
        key: `searching:${activeQuery ?? ""}`,
        phase: "searching",
        label: "Searching...",
        detail,
      };
    }

    if (webSearch.status === "done") {
      const count = webSearch.sources.length;
      if (count > 0) {
        const hostPreview = formatSourceHostsPreview(webSearch.sources);
        return {
          key: `reading:${count}`,
          phase: "reading",
          label: `Reading ${formatWebSourceCountLabel(count, isScrape)}...`,
          detail: hostPreview,
        };
      }
      return {
        key: "thinking-summarizing",
        phase: "thinking",
        label: "Thinking...",
        detail: "Summarizing results",
      };
    }

    if (webSearch.status === "empty") {
      return {
        key: "thinking-empty",
        phase: "thinking",
        label: "Thinking...",
        detail: "Answering directly",
      };
    }
  }

  const activeToolCall = [...mcpToolCalls]
    .reverse()
    .find((call) => call.status === "calling");

  if (activeToolCall) {
    return {
      key: `tool:${activeToolCall.callId}`,
      phase: "tool",
      label: `Using ${activeToolCall.connectorName}...`,
      detail: activeToolCall.toolName,
    };
  }

  if (mcpToolCalls.length > 0) {
    return {
      key: "thinking-tool-synthesis",
      phase: "thinking",
      label: "Thinking...",
      detail: "Reviewing tool results",
    };
  }

  return {
    key: "thinking",
    phase: "thinking",
    label: "Thinking...",
  };
}
