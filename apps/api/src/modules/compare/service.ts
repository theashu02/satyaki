import { randomBytes } from "node:crypto";
import {
  DEFAULT_CHAT_MODEL,
  FREE_ROUTER_MODEL_ID,
  executeWebSearch,
  formatWebSearchPromptContext,
  prepareSearchQueries,
  resolveConfiguredWebSearchProvider,
  resolveParallelSearchMode,
  resolveWebSearchMaxQueries,
  resolveWebSearchMaxResults,
  sanitizeProviderError,
  type CompareEvent,
  type WebSearchProvider,
  type WebSearchResultData,
} from "@satyaki/ai";
import type { PdfToolServices } from "@satyaki/ai-agents/pdf";
import type { McpConnectorManager } from "@satyaki/mcp";
import type { CompareInput } from "./model.js";
import {
  createMockWebSearchProvider,
  streamMockCandidateOutput,
} from "./candidate-mock.js";
import { streamLiveCandidate } from "./candidate-live.js";
import { runSingleCandidate, type CandidateExecutor } from "./event-stream.js";
import {
  MAX_OUTPUT_TOKENS,
  MAX_SUMMARY_OUTPUT_TOKENS,
  WEB_SUMMARY_SYSTEM_PROMPT,
} from "./constants.js";

const PDF_INTENT_RE =
  /\b(pdf|two[\s-]page report|2[\s-]page report|create a report|generate a report|letter pdf|export .*pdf|make .*pdf|stamp .*pdf|fill .*form|shorten the .*section)\b/i;

function shouldEnablePdfTools(params: {
  prompt: string;
  pdfMode?: boolean;
  activeArtifactId?: string;
  hasChatArtifacts: boolean;
}): boolean {
  if (params.pdfMode) return true;
  if (params.activeArtifactId) return true;
  if (params.hasChatArtifacts) return true;
  return PDF_INTENT_RE.test(params.prompt);
}

export interface StreamCompareDeps {
  searchProvider?: WebSearchProvider;
  mcpManager?: McpConnectorManager;
  pdfServices?: PdfToolServices;
  sessionSecret?: string | null;
  planQueries?: (params: {
    prompt: string;
    maxQueries: number;
    signal: AbortSignal;
  }) => Promise<string[]>;
}

function buildGroundedPrompt(
  prompt: string,
  searchResult: WebSearchResultData,
): string {
  return [
    formatWebSearchPromptContext(searchResult),
    "User question:",
    prompt,
  ].join("\n\n");
}

export async function* streamCompare(params: {
  input: CompareInput;
  ownerId?: string;
  signal: AbortSignal;
  isMock: boolean;
  deps?: StreamCompareDeps;
}): AsyncGenerator<CompareEvent> {
  const { input, ownerId, signal, isMock, deps } = params;
  let hasChatArtifacts = false;
  if (deps?.pdfServices && ownerId && input.chatId) {
    const existing = await deps.pdfServices.repo.listArtifactsForChat(
      ownerId,
      input.chatId,
      1,
    );
    hasChatArtifacts = existing.length > 0;
  }
  const pdfEnabled = Boolean(
    deps?.pdfServices &&
      ownerId &&
      input.chatId &&
      shouldEnablePdfTools({
        prompt: input.prompt,
        pdfMode: input.pdfMode,
        activeArtifactId: input.activeArtifactId,
        hasChatArtifacts,
      }),
  );

  const modelId =
    input.model?.trim() ||
    (input.webSearch ? FREE_ROUTER_MODEL_ID : DEFAULT_CHAT_MODEL);
  const turnRequestId =
    input.requestId?.trim() || `req_${randomBytes(10).toString("hex")}`;

  const streamController = new AbortController();
  const onParentAbort = () => streamController.abort();

  if (signal.aborted) {
    streamController.abort();
    return;
  }

  signal.addEventListener("abort", onParentAbort, { once: true });

  let effectivePrompt = input.prompt;
  let searchResult: WebSearchResultData | undefined;

  try {
    if (input.webSearch) {
      const rawQuery = (input.searchQuery ?? input.prompt).trim() || input.prompt;
      const searchMode = input.searchMode ?? resolveParallelSearchMode();
      const maxQueries = resolveWebSearchMaxQueries();
      const maxResults = resolveWebSearchMaxResults();
      const provider =
        deps?.searchProvider ??
        (isMock
          ? createMockWebSearchProvider()
          : resolveConfiguredWebSearchProvider());

      yield {
        event: "search_status",
        data: {
          status: "preparing",
          queries: [],
          provider: provider.id,
          mode: searchMode,
        },
      };

      let queries: string[];
      let objective: string | undefined;
      try {
        if (deps?.planQueries) {
          queries = await deps.planQueries({
            prompt: rawQuery,
            maxQueries,
            signal: streamController.signal,
          });
        } else {
          const prepared = prepareSearchQueries(rawQuery, maxQueries);
          queries = prepared.queries;
          objective = prepared.objective;
        }
      } catch (error) {
        if (streamController.signal.aborted) {
          return;
        }
        const safeError = sanitizeProviderError(
          error,
          "Failed to prepare web search queries.",
        );
        yield {
          event: "search_status",
          data: {
            status: "error",
            queries: [],
            provider: provider.id,
            mode: searchMode,
            error: safeError,
          },
        };
        yield {
          event: "model_error",
          data: { modelId, error: safeError },
        };
        yield { event: "done", data: {} };
        return;
      }

      if (streamController.signal.aborted) {
        return;
      }

      yield {
        event: "search_status",
        data: {
          status: "searching",
          queries,
          provider: provider.id,
          mode: searchMode,
        },
      };

      try {
        searchResult = await executeWebSearch({
          queries,
          objective,
          mode: searchMode,
          provider,
          maxResults,
          maxQueries,
          signal: streamController.signal,
        });
      } catch (error) {
        if (streamController.signal.aborted) {
          return;
        }
        const safeError = sanitizeProviderError(error, "Web search failed.");
        yield {
          event: "search_status",
          data: {
            status: "error",
            queries,
            provider: provider.id,
            mode: searchMode,
            error: safeError,
          },
        };
        yield {
          event: "model_error",
          data: { modelId, error: safeError },
        };
        yield { event: "done", data: {} };
        return;
      }

      if (streamController.signal.aborted) {
        return;
      }

      const isEmpty =
        searchResult.sources.length === 0 && !searchResult.answer?.trim();
      const settledSearchResult: WebSearchResultData = {
        ...searchResult,
        mode: searchResult.mode ?? searchMode,
      };
      searchResult = settledSearchResult;

      yield {
        event: "search_results",
        data: settledSearchResult,
      };
      yield {
        event: "search_status",
        data: {
          status: isEmpty ? "empty" : "done",
          queries: settledSearchResult.queries,
          provider: settledSearchResult.provider,
          mode: searchMode,
        },
      };

      effectivePrompt = buildGroundedPrompt(input.prompt, settledSearchResult);
    }

    const pdfContext =
      pdfEnabled && deps?.pdfServices && ownerId && input.chatId
        ? {
            ownerId,
            chatId: input.chatId,
            requestId: turnRequestId,
            activeArtifactId: input.activeArtifactId,
            selectedVersion: input.selectedVersion,
            services: deps.pdfServices,
            // When web search gathered user-authorized evidence for a research report,
            // disable external connectors during the subsequent PDF generation phase.
            disableExternalToolsForPdfGeneration: Boolean(input.webSearch),
          }
        : undefined;

    const executor: CandidateExecutor = isMock
      ? ({ prompt, signal: execSignal, emit }) =>
          streamMockCandidateOutput({
            modelId,
            prompt,
            displayPrompt: input.searchQuery ?? input.prompt,
            searchResult,
            enabledConnectors: input.enabledConnectors,
            mcpManager: deps?.mcpManager,
            signal: execSignal,
            emit,
          })
      : ({ prompt, signal: execSignal, emit }) =>
          streamLiveCandidate({
            modelId,
            prompt,
            ...(input.webSearch ? { system: WEB_SUMMARY_SYSTEM_PROMPT } : {}),
            disableReasoning:
              Boolean(input.webSearch) || modelId === FREE_ROUTER_MODEL_ID,
            maxOutputTokens: input.webSearch
              ? MAX_SUMMARY_OUTPUT_TOKENS
              : MAX_OUTPUT_TOKENS,
            enabledConnectors: input.enabledConnectors,
            mcpManager: deps?.mcpManager,
            pdfContext,
            signal: execSignal,
            emit,
          });

    yield* runSingleCandidate({
      prompt: effectivePrompt,
      signal: streamController.signal,
      executor,
    });
  } finally {
    streamController.abort();
    signal.removeEventListener("abort", onParentAbort);
  }
}
