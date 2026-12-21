import type { McpToolCallEvent, WebSearchMode } from "@satyaki/types";
import type { GeminiWebSearchState } from "@/common/types";

export interface WebSearchStatusPatch {
  status: GeminiWebSearchState["status"];
  queries?: string[];
  provider?: string;
  mode?: WebSearchMode;
  error?: string;
}

export function mergeWebSearchStatus(
  current: GeminiWebSearchState | null | undefined,
  patch: WebSearchStatusPatch,
): GeminiWebSearchState {
  const base: GeminiWebSearchState = current ?? {
    status: patch.status,
    queries: [],
    sources: [],
    truncated: false,
  };
  return {
    ...base,
    status: patch.status,
    queries: patch.queries ?? base.queries,
    ...(patch.provider !== undefined ? { provider: patch.provider } : {}),
    ...(patch.mode !== undefined ? { mode: patch.mode } : {}),
    ...(patch.error !== undefined ? { error: patch.error } : {}),
  };
}

export function upsertMcpToolCallEntry<T extends McpToolCallEvent>(
  list: T[],
  entry: T,
  matches: (existing: T, candidate: T) => boolean = (existing, candidate) =>
    existing.callId === candidate.callId,
): void {
  const idx = list.findIndex((item) => matches(item, entry));
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.push(entry);
  }
}

export function cancelPendingWebSearch(
  webSearch: GeminiWebSearchState | null | undefined,
): void {
  if (
    webSearch &&
    (webSearch.status === "preparing" || webSearch.status === "searching")
  ) {
    webSearch.status = "cancelled";
  }
}

export function failPendingMcpToolCalls(
  calls: McpToolCallEvent[] | undefined,
  errorMessage: string,
): void {
  if (!calls) return;
  for (const call of calls) {
    if (call.status === "calling") {
      call.status = "error";
      call.error = errorMessage;
    }
  }
}
