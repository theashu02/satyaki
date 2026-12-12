import type { McpToolCallEvent, PdfStageEventData } from "@satyaki/types";
import type { GeminiWebSearchState } from "@/types/gemini";

export type LiveAssistantStatusPhase =
  | "thinking"
  | "searching"
  | "reading"
  | "tool";

export interface LiveAssistantStatus {
  /** Stable transition key that triggers the smooth handoff wipe when stage changes. */
  key: string;
  phase: LiveAssistantStatusPhase;
  /** Primary shimmering status label (e.g. "Thinking...", "Searching...", "Reading 5 sources..."). */
  label: string;
  /** Optional real-time progress text shown inline beside the label. */
  detail?: string;
}

function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function formatSourceHostsPreview(
  sources: readonly { url: string }[],
  maxHosts = 3,
): string | undefined {
  const uniqueHosts: string[] = [];
  for (const source of sources) {
    const host = extractHostname(source.url);
    if (host && !uniqueHosts.includes(host)) {
      uniqueHosts.push(host);
      if (uniqueHosts.length >= maxHosts) break;
    }
  }
  if (uniqueHosts.length === 0) return undefined;
  return uniqueHosts.join(", ");
}

export interface ResolveLiveAssistantStatusInput {
  isStreaming: boolean;
  hasContent: boolean;
  isImageMessage?: boolean;
  webSearch?: GeminiWebSearchState | null;
  mcpToolCalls?: readonly McpToolCallEvent[];
  pdfJobs?: readonly PdfStageEventData[];
}

/**
 * Derives the live ChatGPT-style status indicator state from real streaming,
 * web search, MCP tool-call, and PDF job progress. Returns `null` once answer
 * text starts streaming or streaming finishes.
 */
export function resolveLiveAssistantStatus(
  input: ResolveLiveAssistantStatusInput,
): LiveAssistantStatus | null {
  const {
    isStreaming,
    hasContent,
    isImageMessage = false,
    webSearch,
    mcpToolCalls = [],
    pdfJobs = [],
  } = input;

  if (!isStreaming || hasContent || isImageMessage) {
    return null;
  }

  if (webSearch) {
    if (webSearch.status === "error" || webSearch.status === "cancelled") {
      return null;
    }

    if (webSearch.status === "preparing") {
      return {
        key: "thinking",
        phase: "thinking",
        label: "Thinking...",
      };
    }

    if (webSearch.status === "searching") {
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
          label: `Reading ${count} ${count === 1 ? "source" : "sources"}...`,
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

  const activePdfJob = [...pdfJobs]
    .reverse()
    .find(
      (
        job,
      ): job is typeof job & {
        stage: "reading" | "queued" | "rendering" | "verifying";
      } =>
        job.stage === "reading" ||
        job.stage === "queued" ||
        job.stage === "rendering" ||
        job.stage === "verifying",
    );

  if (activePdfJob) {
    const labelMap = {
      reading: "Reading PDF...",
      queued: "Queueing PDF...",
      rendering: "Rendering PDF...",
      verifying: "Verifying PDF...",
    } as const;
    return {
      key: `pdf:${activePdfJob.jobId}:${activePdfJob.stage}`,
      phase: activePdfJob.stage === "reading" ? "reading" : "tool",
      label: labelMap[activePdfJob.stage],
      detail: activePdfJob.title,
    };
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
