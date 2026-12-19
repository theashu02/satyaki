import type { McpToolCallEvent } from "@satyaki/types";
import {
  formatSourceHostsPreview,
  formatWebSourceCountLabel,
  type GeminiWebSearchState,
} from "@/common";
import {
  getWebSearchResultCount,
  resolveSearchPresentationKind,
  type SearchPresentationKind,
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

const SEARCH_STATUS_META: Readonly<
  Record<
    SearchPresentationKind,
    {
      readonly keyPrefix: string;
      readonly preparingLabel: string;
      readonly searchingLabel: string;
      readonly defaultDetail: string;
      readonly countKind: "web" | "scrape" | "research";
    }
  >
> = {
  web: {
    keyPrefix: "searching",
    preparingLabel: "Thinking...",
    searchingLabel: "Searching...",
    defaultDetail: "the web",
    countKind: "web",
  },
  scrape: {
    keyPrefix: "scraping",
    preparingLabel: "Scraping website...",
    searchingLabel: "Scraping website...",
    defaultDetail: "",
    countKind: "scrape",
  },
  research: {
    keyPrefix: "research",
    preparingLabel: "Searching research papers...",
    searchingLabel: "Searching research papers...",
    defaultDetail: "academic indexes",
    countKind: "research",
  },
  developer: {
    keyPrefix: "developer",
    preparingLabel: "Searching developer docs...",
    searchingLabel: "Searching developer docs...",
    defaultDetail: "developer indexes",
    countKind: "web",
  },
};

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
    if (webSearch.status === "error" || webSearch.status === "cancelled") {
      return null;
    }

    const kind = resolveSearchPresentationKind(webSearch);
    const meta = SEARCH_STATUS_META[kind];

    if (webSearch.status === "preparing") {
      return {
        key: kind === "web" ? "thinking" : `${meta.keyPrefix}-preparing`,
        phase: kind === "web" ? "thinking" : "searching",
        label: meta.preparingLabel,
      };
    }

    if (webSearch.status === "searching") {
      if (kind === "scrape") {
        const hostPreview = formatSourceHostsPreview(
          webSearch.queries.map((url) => ({ url })),
        );
        return {
          key: `scraping:${hostPreview ?? ""}`,
          phase: "searching",
          label: meta.searchingLabel,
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
        : meta.defaultDetail;

      return {
        key: `${meta.keyPrefix}:${activeQuery ?? ""}`,
        phase: "searching",
        label: meta.searchingLabel,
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
          label: `Reading ${formatWebSourceCountLabel(count, meta.countKind)}...`,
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
