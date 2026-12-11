import {
  DEFAULT_ARENA_MODELS,
  DEFAULT_JUDGE_MODEL,
  FREE_ROUTER_MODEL_ID,
  executeWebSearch,
  formatWebSearchPromptContext,
  getModel,
  prepareSearchQueries,
  resolveConfiguredWebSearchProvider,
  resolveParallelSearchMode,
  resolveWebSearchMaxQueries,
  resolveWebSearchMaxResults,
  runBlindJudge,
  sanitizeProviderError,
  streamText,
  type CompareEvent,
  type ModelUsage,
  type WebSearchProvider,
  type WebSearchResultData,
} from "@satyaki/ai";
import {
  createAsyncEventQueue,
  drainEventQueue,
  fisherYatesShuffle,
  formatErrorMessage,
  waitAbortable,
} from "../../shared/asyncQueue.js";
import type { CompareInput } from "./compare.schema.js";

const BLIND_LABELS = ["A", "B", "C"] as const;
const MAX_OUTPUT_TOKENS = 1024;
const MAX_SUMMARY_OUTPUT_TOKENS = 1536;
const WEB_SUMMARY_SYSTEM_PROMPT =
  "You are a fast real-time web and news summarizer. Synthesize the provided search excerpts into a clear, concise answer with bullet takeaways, publication dates when present, and inline clickable markdown links [Source Title](url). Only state facts supported by the excerpts; never invent URLs.";

interface SucceededCandidate {
  modelId: string;
  text: string;
}

type CandidateExecutor = (params: {
  modelId: string;
  index: number;
  prompt: string;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}) => Promise<SucceededCandidate | null>;

function createMockWebSearchProvider(): WebSearchProvider {
  return {
    id: "mock-web-search",
    available: () => true,
    async search({ query }, signal) {
      if (!(await waitAbortable(60, signal ?? new AbortController().signal))) {
        throw new DOMException("Mock web search aborted", "AbortError");
      }
      const encoded = encodeURIComponent(query);
      return {
        sources: [
          {
            url: `https://developer.mozilla.org/en-US/search?q=${encoded}`,
            title: `MDN Reference: ${query}`,
            snippet: `Documentation and guides matching "${query}".`,
            publishedAt: "2026-12-01",
          },
          {
            url: `https://en.wikipedia.org/wiki/Special:Search?search=${encoded}`,
            title: `Overview of ${query}`,
            snippet: `Encyclopedic background and references for "${query}".`,
          },
        ],
        truncated: false,
      };
    },
  };
}

function buildMockChunks(params: {
  modelId: string;
  displayPrompt: string;
  searchResult?: WebSearchResultData;
}): string[] {
  const { modelId, displayPrompt, searchResult } = params;
  const preview = displayPrompt.trim().slice(0, 60);

  if (!searchResult) {
    return [
      `[${modelId}] `,
      `Key analysis for "${preview}": `,
      "modular decomposition keeps boundaries explicit, ",
      "concurrent execution lowers tail latency, ",
      "and structured evaluation verifies quality.",
    ];
  }

  if (searchResult.sources.length === 0) {
    return [
      `[${modelId}] `,
      `No web search results were found for "${preview}". `,
      "Try refining your search terms or disabling web search to answer from general knowledge.",
    ];
  }

  const first = searchResult.sources[0]!;
  const second = searchResult.sources[1];
  const firstLabel = first.title || first.url;
  const citationLine = second
    ? `According to [${firstLabel}](${first.url}) and [${second.title || second.url}](${second.url}), `
    : `According to [${firstLabel}](${first.url}), `;

  return [
    `[${modelId}] `,
    citationLine,
    `verified sources for "${preview}" highlight up-to-date reference guidance.`,
  ];
}

async function streamMockCandidateOutput(params: {
  modelId: string;
  index: number;
  prompt: string;
  displayPrompt?: string;
  searchResult?: WebSearchResultData;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}): Promise<SucceededCandidate | null> {
  const {
    modelId,
    index,
    prompt,
    displayPrompt,
    searchResult,
    signal,
    emit,
  } = params;
  const startedAt = performance.now();
  const chunks = buildMockChunks({
    modelId,
    displayPrompt: displayPrompt ?? prompt,
    searchResult,
  });

  if (!(await waitAbortable(40 + index * 35, signal))) {
    return null;
  }

  let ttftMs: number | null = null;
  let fullText = "";

  for (const delta of chunks) {
    if (signal.aborted) {
      return null;
    }
    if (ttftMs === null) {
      ttftMs = Math.max(1, Math.round(performance.now() - startedAt));
    }
    fullText += delta;
    emit({ event: "model_delta", data: { modelId, delta } });
    if (!(await waitAbortable(30 + index * 10, signal))) {
      return null;
    }
  }

  const totalMs = Math.max(1, Math.round(performance.now() - startedAt));
  emit({
    event: "model_done",
    data: {
      modelId,
      ttftMs: ttftMs ?? totalMs,
      totalMs,
      usage: {
        inputTokens: Math.max(8, prompt.split(/\s+/).length * 2),
        outputTokens: chunks.length * 6,
      },
    },
  });

  return { modelId, text: fullText };
}

async function streamLiveCandidate(params: {
  modelId: string;
  prompt: string;
  system?: string;
  disableReasoning?: boolean;
  maxOutputTokens?: number;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}): Promise<SucceededCandidate | null> {
  const {
    modelId,
    prompt,
    system,
    disableReasoning = false,
    maxOutputTokens = MAX_OUTPUT_TOKENS,
    signal,
    emit,
  } = params;
  const startedAt = performance.now();
  let ttftMs: number | null = null;
  let accumulated = "";
  let usage: ModelUsage = { inputTokens: 0, outputTokens: 0 };

  try {
    const result = streamText({
      model: getModel(modelId, { disableReasoning }),
      ...(system ? { system } : {}),
      prompt,
      maxOutputTokens,
      abortSignal: signal,
    });

    for await (const part of result.fullStream) {
      if (signal.aborted) {
        return null;
      }

      if (part.type === "text-delta" && part.text.length > 0) {
        if (ttftMs === null) {
          ttftMs = Math.max(0, Math.round(performance.now() - startedAt));
        }
        accumulated += part.text;
        emit({ event: "model_delta", data: { modelId, delta: part.text } });
      } else if (part.type === "error") {
        throw part.error instanceof Error
          ? part.error
          : new Error(formatErrorMessage(part.error));
      } else if (part.type === "finish") {
        usage = {
          inputTokens: part.totalUsage.inputTokens ?? 0,
          outputTokens: part.totalUsage.outputTokens ?? 0,
        };
      }
    }

    if (signal.aborted) {
      return null;
    }

    if (!accumulated.trim()) {
      throw new Error(`Model "${modelId}" produced an empty response.`);
    }

    const totalMs = Math.max(0, Math.round(performance.now() - startedAt));
    emit({
      event: "model_done",
      data: {
        modelId,
        ttftMs: ttftMs ?? totalMs,
        totalMs,
        usage,
      },
    });

    return { modelId, text: accumulated };
  } catch (error) {
    if (!signal.aborted) {
      emit({
        event: "model_error",
        data: {
          modelId,
          error: sanitizeProviderError(error, formatErrorMessage(error)),
        },
      });
    }
    return null;
  }
}

async function* runCandidateFanOut(params: {
  models: readonly string[];
  prompt: string;
  signal: AbortSignal;
  executor: CandidateExecutor;
  succeededOut: SucceededCandidate[];
}): AsyncGenerator<CompareEvent> {
  const { models, prompt, signal, executor, succeededOut } = params;
  const queue = createAsyncEventQueue<CompareEvent>();
  let active = models.length;

  const tasks = models.map(async (modelId, index) => {
    try {
      const candidate = await executor({
        modelId,
        index,
        prompt,
        signal,
        emit: (event) => queue.push(event),
      });
      if (candidate) {
        succeededOut.push(candidate);
      }
    } finally {
      active -= 1;
      queue.wake();
    }
  });

  try {
    yield* drainEventQueue({
      queue,
      isDone: () => active === 0,
      signal,
    });
  } finally {
    await Promise.allSettled(tasks);
  }
}

async function* evaluateCandidates(params: {
  prompt: string;
  models: readonly string[];
  judgeModel: string;
  succeeded: readonly SucceededCandidate[];
  signal: AbortSignal;
  isMock: boolean;
}): AsyncGenerator<CompareEvent> {
  const { prompt, models, judgeModel, succeeded, signal, isMock } = params;

  if (signal.aborted) {
    return;
  }

  if (models.length <= 1) {
    yield { event: "done", data: {} };
    return;
  }

  if (succeeded.length === 0) {
    yield {
      event: "judge_error",
      data: { error: "All candidate models failed to generate a response." },
    };
    yield { event: "done", data: {} };
    return;
  }

  const shuffled = fisherYatesShuffle(succeeded);
  yield { event: "judge_start", data: { judgeModel } };

  if (isMock) {
    if (!(await waitAbortable(80, signal))) {
      return;
    }
    const rankings = shuffled.map((entry, idx) => ({
      modelId: entry.modelId,
      rank: idx + 1,
      accuracyScore: Math.max(6, 10 - idx),
      clarityScore: Math.max(6, 9 - idx),
      rationale: `Mock evaluation rank #${idx + 1} based on directness and clarity.`,
    }));

    yield {
      event: "judge_result",
      data: {
        judgeModel,
        winnerModel: rankings[0]?.modelId ?? models[0] ?? "unknown",
        summary:
          "Simulated blind evaluation ranked candidates cleanly by structure and conciseness.",
        rankings,
      },
    };
    yield { event: "done", data: {} };
    return;
  }

  try {
    const verdict = await runBlindJudge({
      prompt,
      judgeModelId: judgeModel,
      entries: shuffled.map((entry, idx) => ({
        label: BLIND_LABELS[idx] ?? `Option_${idx + 1}`,
        modelId: entry.modelId,
        text: entry.text,
      })),
      abortSignal: signal,
    });
    if (!signal.aborted) {
      yield { event: "judge_result", data: verdict };
    }
  } catch (error) {
    if (!signal.aborted) {
      yield {
        event: "judge_error",
        data: { error: formatErrorMessage(error) },
      };
    }
  }

  if (!signal.aborted) {
    yield { event: "done", data: {} };
  }
}

export interface StreamCompareDeps {
  searchProvider?: WebSearchProvider;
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
  signal: AbortSignal;
  isMock: boolean;
  deps?: StreamCompareDeps;
}): AsyncGenerator<CompareEvent> {
  const { input, signal, isMock, deps } = params;
  const models: readonly string[] = input.models?.length
    ? input.models
    : input.webSearch
      ? [FREE_ROUTER_MODEL_ID]
      : DEFAULT_ARENA_MODELS;
  const judgeModel = input.judgeModel?.trim() || DEFAULT_JUDGE_MODEL;

  const streamController = new AbortController();
  const onParentAbort = () => streamController.abort();

  if (signal.aborted) {
    streamController.abort();
    return;
  }

  signal.addEventListener("abort", onParentAbort, { once: true });

  const succeeded: SucceededCandidate[] = [];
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
        for (const modelId of models) {
          yield {
            event: "model_error",
            data: { modelId, error: safeError },
          };
        }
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
        for (const modelId of models) {
          yield {
            event: "model_error",
            data: { modelId, error: safeError },
          };
        }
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

    const executor: CandidateExecutor = isMock
      ? ({ modelId, index, prompt, signal: execSignal, emit }) =>
          streamMockCandidateOutput({
            modelId,
            index,
            prompt,
            displayPrompt: input.searchQuery ?? input.prompt,
            searchResult,
            signal: execSignal,
            emit,
          })
      : ({ modelId, prompt, signal: execSignal, emit }) =>
          streamLiveCandidate({
            modelId,
            prompt,
            ...(input.webSearch ? { system: WEB_SUMMARY_SYSTEM_PROMPT } : {}),
            disableReasoning:
              Boolean(input.webSearch) || modelId === FREE_ROUTER_MODEL_ID,
            maxOutputTokens: input.webSearch
              ? MAX_SUMMARY_OUTPUT_TOKENS
              : MAX_OUTPUT_TOKENS,
            signal: execSignal,
            emit,
          });

    yield* runCandidateFanOut({
      models,
      prompt: effectivePrompt,
      signal: streamController.signal,
      executor,
      succeededOut: succeeded,
    });

    yield* evaluateCandidates({
      prompt: effectivePrompt,
      models,
      judgeModel,
      succeeded,
      signal: streamController.signal,
      isMock,
    });
  } finally {
    streamController.abort();
    signal.removeEventListener("abort", onParentAbort);
  }
}
