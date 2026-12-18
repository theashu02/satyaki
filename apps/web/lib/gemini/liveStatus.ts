import type { McpToolCallEvent } from "@satyaki/types";
import {
  formatSourceHostsPreview,
  formatWebSourceCountLabel,
  type GeminiWebSearchState,
} from "@/common";
import {
  getWebSearchResultCount,
  isResearchPaperSearchState,
} from "./webSearchPresentation";

export type LiveAssistantStatusPhase =
  "thinking" | "searching" | "reading" | "tool";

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
    const isResearchPaper = isResearchPaperSearchState(webSearch);
    const isScrape = !isResearchPaper && webSearch.provider === "firecrawl";

    if (webSearch.status === "error" || webSearch.status === "cancelled") {
      return null;
    }

    if (webSearch.status === "preparing") {
      if (isResearchPaper) {
        return {
          key: "research-preparing",
          phase: "searching",
          label: "Searching research papers...",
        };
      }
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

      const activeQuery = webSearch.queries
        .find((q) => q.trim().length > 0)
        ?.trim();
      const extraCount =
        webSearch.queries.length > 1 ? webSearch.queries.length - 1 : 0;
      const detail = activeQuery
        ? extraCount > 0
          ? `for "${activeQuery}" (+${extraCount} more)`
          : `for "${activeQuery}"`
        : isResearchPaper
          ? "academic indexes"
          : "the web";

      return {
        key: `${isResearchPaper ? "research" : "searching"}:${activeQuery ?? ""}`,
        phase: "searching",
        label: isResearchPaper
          ? "Searching research papers..."
          : "Searching...",
        detail,
      };
    }

    if (webSearch.status === "done") {
      const count = getWebSearchResultCount(webSearch);
      if (count > 0) {
        const hostPreview = formatSourceHostsPreview(webSearch.sources);
        return {
          key: `reading:${count}`,
          phase: "reading",
          label: `Reading ${formatWebSourceCountLabel(
            count,
            isResearchPaper ? "research" : isScrape ? "scrape" : "web",
          )}...`,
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

  let activeToolCall: McpToolCallEvent | undefined;
  for (let index = mcpToolCalls.length - 1; index >= 0; index -= 1) {
    const toolCall = mcpToolCalls[index];
    if (toolCall?.status === "calling") {
      activeToolCall = toolCall;
      break;
    }
  }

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
