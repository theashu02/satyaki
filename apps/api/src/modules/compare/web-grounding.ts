import {
  executeFirecrawlDeveloperSearch,
  executeFirecrawlResearchPaperSearch,
  executeFirecrawlScrape,
  executeWebSearch,
  extractDeveloperQuery,
  extractResearchPaperQuery,
  extractScrapeUrlsFromPrompt,
  formatFirecrawlDeveloperPromptContext,
  formatFirecrawlPromptContext,
  formatFirecrawlResearchPromptContext,
  formatWebSearchPromptContext,
  hasDeveloperMention,
  hasResearchPaperMention,
  prepareSearchQueries,
  resolveConfiguredFirecrawlDeveloperProvider,
  resolveConfiguredFirecrawlProvider,
  resolveConfiguredFirecrawlResearchProvider,
  resolveConfiguredWebSearchProvider,
  resolveParallelSearchMode,
  resolveWebSearchMaxQueries,
  resolveWebSearchMaxResults,
  sanitizeProviderError,
  stripDeveloperMentions,
  type FirecrawlDeveloperProvider,
  type FirecrawlResearchPaperProvider,
  type FirecrawlScrapeProvider,
  type FirecrawlScrapeResult,
  type WebSearchMode,
  type WebSearchProvider,
  type WebSearchResultData,
} from "@satyaki/ai";
import type { CompareInput } from "./model.js";

export interface SearchStatusData {
  status: "preparing" | "searching" | "done" | "empty" | "error";
  queries: string[];
  provider?: string;
  mode?: WebSearchMode;
  error?: string;
}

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
  readonly error?: string;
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

async function runIndexGrounding(params: {
  providerId: string;
  query: string;
  fallback: string;
  effectivePrompt: string;
  userQuestion?: string;
  signal: AbortSignal;
  onStatus?: (data: SearchStatusData) => void;
  onResults?: (data: WebSearchResultData) => void;
  execute: () => Promise<{
    resultData: WebSearchResultData;
    context: string;
    count: number;
  }>;
}): Promise<WebGroundingOutcome> {
  const { providerId, query, signal, onStatus, onResults } = params;
  const queries = query ? [query] : [];
  const aborted: WebGroundingOutcome = {
    ok: false,
    prompt: params.effectivePrompt,
    usedWebContext: false,
  };

  onStatus?.({ status: "preparing", queries, provider: providerId });
  if (signal.aborted) return aborted;
  onStatus?.({ status: "searching", queries, provider: providerId });

  try {
    const { resultData, context, count } = await params.execute();
    if (signal.aborted) return aborted;

    onResults?.(resultData);
    onStatus?.({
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
  } catch (error) {
    if (signal.aborted) return aborted;
    const safeError = sanitizeProviderError(error, params.fallback);
    onStatus?.({
      status: "error",
      queries,
      provider: providerId,
      error: safeError,
    });
    return {
      ok: false,
      prompt: params.effectivePrompt,
      usedWebContext: false,
      error: safeError,
    };
  }
}

export async function runWebGrounding(
  params: {
    input: Omit<CompareInput, "messages">;
    rawUserPrompt: string;
    effectivePrompt: string;
    signal: AbortSignal;
    onStatus?: (data: SearchStatusData) => void;
    onResults?: (data: WebSearchResultData) => void;
  } & WebGroundingDeps,
): Promise<WebGroundingOutcome> {
  const {
    input,
    rawUserPrompt,
    effectivePrompt,
    signal,
    onStatus,
    onResults,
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

  if (Boolean(input.researchPaper) || hasResearchPaperMention(rawUserPrompt)) {
    const provider =
      researchProvider ?? resolveConfiguredFirecrawlResearchProvider();
    const query = extractResearchPaperQuery(
      input.researchQuery ?? rawUserPrompt,
    );
    return runIndexGrounding({
      providerId: provider.id,
      query,
      fallback: "Research paper search failed.",
      effectivePrompt,
      signal,
      onStatus,
      onResults,
      execute: async () => {
        const r = await executeFirecrawlResearchPaperSearch({
          query,
          provider,
          signal,
        });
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
    return runIndexGrounding({
      providerId: provider.id,
      query,
      fallback: "Developer search failed.",
      effectivePrompt,
      userQuestion: stripDeveloperMentions(effectivePrompt),
      signal,
      onStatus,
      onResults,
      execute: async () => {
        const r = await executeFirecrawlDeveloperSearch({
          query,
          provider,
          signal,
        });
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

  onStatus?.({
    status: "preparing",
    queries: activeSearchProvider ? [] : scrapeUrls,
    provider: providerId,
    ...(searchMode !== undefined ? { mode: searchMode } : {}),
  });

  if (signal.aborted) return abortedOutcome;

  let queries = scrapeUrls;
  let objective: string | undefined;

  if (activeSearchProvider && searchMode) {
    const rawQuery =
      (input.searchQuery ?? effectivePrompt).trim() || effectivePrompt;
    try {
      if (planQueries) {
        queries = await planQueries({ prompt: rawQuery, maxQueries, signal });
      } else {
        const prepared = prepareSearchQueries(rawQuery, maxQueries);
        queries = prepared.queries;
        objective = prepared.objective;
      }
    } catch (error) {
      if (signal.aborted) return abortedOutcome;
      const safeError = sanitizeProviderError(
        error,
        "Failed to prepare web search queries.",
      );
      onStatus?.({
        status: "error",
        queries: [],
        provider: providerId,
        mode: searchMode,
        error: safeError,
      });
      return {
        ok: false,
        prompt: effectivePrompt,
        usedWebContext: false,
        error: safeError,
      };
    }
    if (signal.aborted) return abortedOutcome;
  }

  onStatus?.({
    status: "searching",
    queries,
    provider: providerId,
    ...(searchMode !== undefined ? { mode: searchMode } : {}),
  });

  try {
    let resultData: WebSearchResultData;
    let isEmpty: boolean;
    let contextBlocks: string[];

    if (!activeSearchProvider || !searchMode) {
      if (!activeScrapeProvider) {
        throw new Error("Website scrape provider unavailable.");
      }
      const scraped = await executeFirecrawlScrape({
        urls: scrapeUrls,
        provider: activeScrapeProvider,
        signal,
      });
      resultData = scraped.resultData;
      isEmpty =
        scraped.resultData.sources.length === 0 &&
        scraped.pages.every((page) => !page.markdown.trim());
      contextBlocks = [formatFirecrawlPromptContext(scraped)];
    } else {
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

      resultData = mergeScrapedAndSearchResults(
        {
          ...searchResult,
          mode: searchResult.mode ?? searchMode,
        },
        scrapedResult,
      );
      isEmpty =
        resultData.sources.length === 0 && !resultData.answer?.trim();
      contextBlocks = [
        ...(scrapedResult ? [formatFirecrawlPromptContext(scrapedResult)] : []),
        formatWebSearchPromptContext(resultData),
      ];
    }

    if (signal.aborted) return abortedOutcome;

    onResults?.(resultData);
    onStatus?.({
      status: isEmpty ? "empty" : "done",
      queries: resultData.queries,
      provider: resultData.provider,
      ...(searchMode !== undefined ? { mode: searchMode } : {}),
    });

    return {
      ok: true,
      prompt: [...contextBlocks, "User question:", effectivePrompt].join("\n\n"),
      searchResult: resultData,
      usedWebContext: true,
    };
  } catch (error) {
    if (signal.aborted) return abortedOutcome;
    const safeError = sanitizeProviderError(
      error,
      activeSearchProvider ? "Web search failed." : "Website scrape failed.",
    );
    onStatus?.({
      status: "error",
      queries,
      provider: providerId,
      ...(searchMode !== undefined ? { mode: searchMode } : {}),
      error: safeError,
    });
    return {
      ok: false,
      prompt: effectivePrompt,
      usedWebContext: false,
      error: safeError,
    };
  }
}
