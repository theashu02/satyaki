import {
  executeFirecrawlDeveloperSearch,
  extractDeveloperQuery,
  formatFirecrawlDeveloperPromptContext,
  hasDeveloperMention,
  resolveConfiguredFirecrawlDeveloperProvider,
  type FirecrawlDeveloperProvider,
  executeFirecrawlResearchPaperSearch,
  executeFirecrawlScrape,
  executeWebSearch,
  extractResearchPaperQuery,
  extractScrapeUrlsFromPrompt,
  formatFirecrawlPromptContext,
  formatFirecrawlResearchPromptContext,
  formatWebSearchPromptContext,
  hasResearchPaperMention,
  prepareSearchQueries,
  resolveConfiguredFirecrawlProvider,
  resolveConfiguredFirecrawlResearchProvider,
  resolveConfiguredWebSearchProvider,
  resolveParallelSearchMode,
  resolveWebSearchMaxQueries,
  resolveWebSearchMaxResults,
  sanitizeProviderError,
  stripDeveloperMentions,
  type CompareEvent,
  type FirecrawlResearchPaperProvider,
  type FirecrawlScrapeProvider,
  type FirecrawlScrapeResult,
  type WebSearchProvider,
  type WebSearchResultData,
} from "@satyaki/ai";
import type { CompareInput } from "./model.js";

export interface WebGroundingDeps {
  searchProvider?: WebSearchProvider;
  scrapeProvider?: FirecrawlScrapeProvider;
  researchProvider?: FirecrawlResearchPaperProvider;
  developerProvider?: FirecrawlDeveloperProvider;
  planQueries?: (params: {
    prompt: string;
    maxQueries: number;
    signal: AbortSignal;
  }) => Promise<string[]>;
}

export interface WebGroundingOutcome {
  readonly ok: boolean;
  readonly prompt: string;
  readonly searchResult?: WebSearchResultData;
  readonly usedWebContext: boolean;
}

interface GroundingErrorContext {
  readonly error: unknown;
  readonly fallback: string;
  readonly queries: string[];
  readonly providerId: string;
  readonly modelId: string;
  readonly mode?: CompareInput["searchMode"];
}

function buildGroundingErrorEvents(
  params: GroundingErrorContext,
): CompareEvent[] {
  const safeError = sanitizeProviderError(params.error, params.fallback);
  return [
    {
      event: "search_status",
      data: {
        status: "error",
        queries: params.queries,
        provider: params.providerId,
        ...(params.mode !== undefined ? { mode: params.mode } : {}),
        error: safeError,
      },
    },
    {
      event: "model_error",
      data: { modelId: params.modelId, error: safeError },
    },
    { event: "done", data: {} },
  ];
}

function buildSearchStatusEvent(params: {
  status: "preparing" | "searching" | "done" | "empty";
  queries: string[];
  provider?: string;
  mode?: CompareInput["searchMode"];
}): CompareEvent {
  return {
    event: "search_status",
    data: {
      status: params.status,
      queries: params.queries,
      ...(params.provider !== undefined ? { provider: params.provider } : {}),
      ...(params.mode !== undefined ? { mode: params.mode } : {}),
    },
  };
}

async function* runGroundingStage<T>(
  stage: () => Promise<T>,
  context: Omit<GroundingErrorContext, "error"> & { signal: AbortSignal },
): AsyncGenerator<CompareEvent, { ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await stage() };
  } catch (error) {
    if (!context.signal.aborted) {
      yield* buildGroundingErrorEvents({
        error,
        fallback: context.fallback,
        queries: context.queries,
        providerId: context.providerId,
        modelId: context.modelId,
        mode: context.mode,
      });
    }
    return { ok: false };
  }
}

function mergeScrapedAndSearchResults(
  searchResult: WebSearchResultData,
  scraped?: FirecrawlScrapeResult,
): WebSearchResultData {
  if (!scraped || scraped.resultData.sources.length === 0) {
    return searchResult;
  }

  const seenUrls = new Set(scraped.resultData.sources.map((s) => s.url));
  return {
    ...searchResult,
    sources: [
      ...scraped.resultData.sources,
      ...searchResult.sources.filter((s) => !seenUrls.has(s.url)),
    ],
  };
}

/** Shared flow for single-query Firecrawl indexes (research, developer). */
async function* runIndexGrounding(params: {
  providerId: string;
  query: string;
  fallback: string;
  effectivePrompt: string;
  userQuestion?: string;
  modelId: string;
  signal: AbortSignal;
  execute: () => Promise<{ resultData: WebSearchResultData; context: string; count: number }>;
}): AsyncGenerator<CompareEvent, WebGroundingOutcome> {
  const { providerId, query, signal } = params;
  const queries = query ? [query] : [];
  const aborted: WebGroundingOutcome = {
    ok: false,
    prompt: params.effectivePrompt,
    usedWebContext: false,
  };

  yield buildSearchStatusEvent({ status: "preparing", queries, provider: providerId });
  if (signal.aborted) return aborted;
  yield buildSearchStatusEvent({ status: "searching", queries, provider: providerId });

  const stage = yield* runGroundingStage(params.execute, {
    signal,
    fallback: params.fallback,
    queries,
    providerId,
    modelId: params.modelId,
  });
  if (!stage.ok || signal.aborted) return aborted;

  const { resultData, context, count } = stage.value;
  yield { event: "search_results", data: resultData };
  yield buildSearchStatusEvent({
    status: count === 0 ? "empty" : "done",
    queries: resultData.queries,
    provider: resultData.provider,
  });

  return {
    ok: true,
  prompt: [
    context,
    "User question:",
    params.userQuestion || query || params.effectivePrompt,
  ].join("\n\n"),
    searchResult: resultData,
    usedWebContext: true,
  };
}

export async function* streamWebGrounding(
  params: {
    input: CompareInput;
    effectivePrompt: string;
    modelId: string;
    signal: AbortSignal;
  } & WebGroundingDeps,
): AsyncGenerator<CompareEvent, WebGroundingOutcome> {
  const {
    input,
    effectivePrompt,
    modelId,
    signal,
    searchProvider,
    scrapeProvider,
    researchProvider,
    developerProvider,
    planQueries,
  } = params;

  const abortedOutcome: WebGroundingOutcome = {
    ok: false,
    prompt: effectivePrompt,
    usedWebContext: false,
  };

  const rawUserPrompt = input.userPrompt ?? input.prompt;
  const wantsResearchPapers =
    Boolean(input.researchPaper) || hasResearchPaperMention(rawUserPrompt);

  if (wantsResearchPapers) {
    const provider =
      researchProvider ?? resolveConfiguredFirecrawlResearchProvider();
    const query = extractResearchPaperQuery(input.researchQuery ?? rawUserPrompt);
    return yield* runIndexGrounding({
      providerId: provider.id,
      query,
      fallback: "Research paper search failed.",
      effectivePrompt,
      modelId,
      signal,
      execute: async () => {
        const r = await executeFirecrawlResearchPaperSearch({ query, provider, signal });
        return {
          resultData: r.resultData,
          context: formatFirecrawlResearchPromptContext(r),
          count: r.papers.length,
        };
      },
    });
  }

  if (input.developerSearch || hasDeveloperMention(rawUserPrompt)) {
    const provider =
      developerProvider ?? resolveConfiguredFirecrawlDeveloperProvider();
    const query = extractDeveloperQuery(input.developerQuery ?? rawUserPrompt);
    return yield* runIndexGrounding({
      providerId: provider.id,
      query,
      fallback: "Developer search failed.",
      effectivePrompt,
      userQuestion: stripDeveloperMentions(effectivePrompt),
      modelId,
      signal,
      execute: async () => {
        const r = await executeFirecrawlDeveloperSearch({ query, provider, signal });
        return {
          resultData: r.resultData,
          context: formatFirecrawlDeveloperPromptContext(r),
          count: r.items.length,
        };
      },
    });
  }

  const scrapeUrls = extractScrapeUrlsFromPrompt(rawUserPrompt);
  const resolvedScrapeProvider =
    scrapeUrls.length > 0
      ? (scrapeProvider ?? resolveConfiguredFirecrawlProvider())
      : undefined;
  const activeScrapeProvider = resolvedScrapeProvider?.available()
    ? resolvedScrapeProvider
    : undefined;

  if (!input.webSearch && !activeScrapeProvider) {
    return { ok: true, prompt: effectivePrompt, usedWebContext: false };
  }

  const searchMode = input.webSearch
    ? (input.searchMode ?? resolveParallelSearchMode())
    : undefined;
  const activeSearchProvider = input.webSearch
    ? (searchProvider ?? resolveConfiguredWebSearchProvider())
    : undefined;
  const maxQueries = resolveWebSearchMaxQueries();
  const maxResults = resolveWebSearchMaxResults();
  const providerId = activeSearchProvider
    ? activeSearchProvider.id
    : (activeScrapeProvider?.id ?? "firecrawl");

  yield buildSearchStatusEvent({
    status: "preparing",
    queries: activeSearchProvider ? [] : scrapeUrls,
    provider: providerId,
    mode: searchMode,
  });

  if (signal.aborted) {
    return abortedOutcome;
  }

  let queries = scrapeUrls;
  let objective: string | undefined;

  if (activeSearchProvider && searchMode) {
    const rawQuery = (input.searchQuery ?? input.prompt).trim() || input.prompt;
    const prepStage = yield* runGroundingStage(
      async () => {
        if (planQueries) {
          return {
            queries: await planQueries({
              prompt: rawQuery,
              maxQueries,
              signal,
            }),
            objective: undefined,
          };
        }
        return prepareSearchQueries(rawQuery, maxQueries);
      },
      {
        signal,
        fallback: "Failed to prepare web search queries.",
        queries: [],
        providerId,
        modelId,
        mode: searchMode,
      },
    );
    if (!prepStage.ok || signal.aborted) {
      return abortedOutcome;
    }
    queries = prepStage.value.queries;
    objective = prepStage.value.objective;
  }

  yield buildSearchStatusEvent({
    status: "searching",
    queries,
    provider: providerId,
    mode: searchMode,
  });

  const execStage = yield* runGroundingStage(
    async () => {
      if (!activeSearchProvider || !searchMode) {
        if (!activeScrapeProvider) {
          throw new Error("Website scrape provider unavailable.");
        }
        const scraped = await executeFirecrawlScrape({
          urls: scrapeUrls,
          provider: activeScrapeProvider,
          signal,
        });
        return {
          resultData: scraped.resultData,
          isEmpty:
            scraped.resultData.sources.length === 0 &&
            scraped.pages.every((page) => !page.markdown.trim()),
          contextBlocks: [formatFirecrawlPromptContext(scraped)],
        };
      }

      const scrapePromise = activeScrapeProvider
        ? executeFirecrawlScrape({
            urls: scrapeUrls,
            provider: activeScrapeProvider,
            signal,
          }).catch(() => undefined)
        : Promise.resolve(undefined);

      const [searchResult, scrapedResult] = await Promise.all([
        executeWebSearch({
          queries,
          objective,
          mode: searchMode,
          provider: activeSearchProvider,
          maxResults,
          maxQueries,
          signal,
        }),
        scrapePromise,
      ]);

      const settled = mergeScrapedAndSearchResults(
        {
          ...searchResult,
          mode: searchResult.mode ?? searchMode,
        },
        scrapedResult,
      );
      return {
        resultData: settled,
        isEmpty: settled.sources.length === 0 && !settled.answer?.trim(),
        contextBlocks: [
          ...(scrapedResult
            ? [formatFirecrawlPromptContext(scrapedResult)]
            : []),
          formatWebSearchPromptContext(settled),
        ],
      };
    },
    {
      signal,
      fallback: activeSearchProvider
        ? "Web search failed."
        : "Website scrape failed.",
      queries,
      providerId,
      modelId,
      mode: searchMode,
    },
  );

  if (!execStage.ok || signal.aborted) {
    return abortedOutcome;
  }

  const { resultData, isEmpty, contextBlocks } = execStage.value;

  yield {
    event: "search_results",
    data: resultData,
  };
  yield buildSearchStatusEvent({
    status: isEmpty ? "empty" : "done",
    queries: resultData.queries,
    provider: resultData.provider,
    mode: searchMode,
  });

  return {
    ok: true,
    prompt: [...contextBlocks, "User question:", effectivePrompt].join("\n\n"),
    searchResult: resultData,
    usedWebContext: true,
  };
}
