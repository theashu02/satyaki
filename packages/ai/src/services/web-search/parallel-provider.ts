import Parallel, {
  APIError,
  APIUserAbortError,
  type ClientOptions,
} from "parallel-web";
import type {
  SearchResult,
} from "parallel-web/resources/top-level";
import { sanitizeProviderError } from "../../common/errors/sanitize-provider-error.js";
import {
  PARALLEL_API_MAX_RESULTS,
  WEB_SEARCH_MAX_CHARS_PER_RESULT,
  WEB_SEARCH_MAX_CHARS_TOTAL,
  WEB_SEARCH_MAX_RESULTS,
  WEB_SEARCH_TIMEOUT_MS,
  resolveParallelSearchMode,
  resolvePositiveEnvInt,
  resolveWebSearchMaxResults,
} from "./config.js";
import { WebSearchError } from "./errors.js";
import type {
  ParallelSearchClient,
  ParallelSearchMode,
  WebSearchProvider,
  WebSearchProviderRequest,
  WebSearchProviderResult,
  WebSearchSource,
} from "./types.js";

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (error instanceof APIUserAbortError) return true;
  if (error instanceof WebSearchError && error.code === "WEB_ABORTED") {
    return true;
  }
  return (
    error instanceof DOMException &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new WebSearchError("Web search aborted", "WEB_ABORTED", {
      cause: signal.reason,
    });
  }
}

function isPositiveInteger(value: number | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function scrubSearchError(
  error: unknown,
  fallback: string,
  secret?: string,
): string {
  let sanitized = sanitizeProviderError(error, fallback);
  const trimmedSecret = secret?.trim();
  if (trimmedSecret) {
    sanitized = sanitized.split(trimmedSecret).join("[redacted]");
  }
  return sanitized;
}

export class ParallelWebSearchProvider implements WebSearchProvider {
  readonly id = "parallel";

  constructor(
    private readonly options: {
      apiKey: string;
      baseURL?: string;
      mode?: ParallelSearchMode;
      maxResults?: number;
      maxCharsTotal?: number;
      maxCharsPerResult?: number;
      timeoutMs?: number;
      fetch?: ClientOptions["fetch"];
      client?: ParallelSearchClient;
    },
  ) {}

  available(): boolean {
    if (this.options.client) return true;
    return (
      this.options.apiKey.trim().length > 0 &&
      URL.canParse(this.options.baseURL ?? "https://api.parallel.ai")
    );
  }

  async search(
    request: WebSearchProviderRequest,
    signal?: AbortSignal,
  ): Promise<WebSearchProviderResult> {
    const apiKey = this.options.apiKey.trim();
    if (!this.options.client && !apiKey) {
      throw new WebSearchError(
        "Missing PARALLEL_API_KEY environment variable.",
        "WEB_PROVIDER_CREDENTIAL_MISSING",
      );
    }

    throwIfAborted(signal);

    const searchQueries =
      request.queries && request.queries.length > 0
        ? request.queries.map((q) => q.trim()).filter(Boolean)
        : [request.query.trim()].filter(Boolean);

    if (searchQueries.length === 0) {
      throw new WebSearchError(
        "Search queries must contain at least one non-empty string.",
        "WEB_INVALID_ARGS",
      );
    }

    const maxResults = Math.min(
      isPositiveInteger(request.maxResults)
        ? request.maxResults
        : (this.options.maxResults ?? WEB_SEARCH_MAX_RESULTS),
      PARALLEL_API_MAX_RESULTS,
    );
    const maxCharsTotal =
      this.options.maxCharsTotal ?? WEB_SEARCH_MAX_CHARS_TOTAL;
    const maxCharsPerResult =
      this.options.maxCharsPerResult ?? WEB_SEARCH_MAX_CHARS_PER_RESULT;
    const timeoutMs = this.options.timeoutMs ?? WEB_SEARCH_TIMEOUT_MS;

    const rawObjective = request.objective?.trim();
    const objective =
      rawObjective &&
      !(
        searchQueries.length === 1 &&
        searchQueries[0]!.toLowerCase() === rawObjective.toLowerCase()
      )
        ? rawObjective
        : undefined;

    const client: ParallelSearchClient =
      this.options.client ??
      new Parallel({
        apiKey,
        baseURL: this.options.baseURL?.trim() || undefined,
        timeout: timeoutMs,
        maxRetries: 1,
        ...(this.options.fetch ? { fetch: this.options.fetch } : {}),
      });

    const effectiveMode = request.mode ?? this.options.mode ?? "fast";

    let response: SearchResult;
    try {
      response = await client.search(
        {
          search_queries: searchQueries,
          ...(objective ? { objective } : {}),
          mode: effectiveMode,
          max_chars_total: maxCharsTotal,
          advanced_settings: {
            max_results: maxResults,
            excerpt_settings: {
              max_chars_per_result: maxCharsPerResult,
            },
          },
        },
        {
          ...(signal ? { signal } : {}),
          timeout: timeoutMs,
        },
      );
    } catch (error) {
      if (isAbortError(error, signal)) {
        throw new WebSearchError("Parallel web search aborted", "WEB_ABORTED", {
          cause: error,
        });
      }
      const fallback =
        error instanceof APIError
          ? "Parallel Search API error (HTTP " +
            (error.status ?? "unknown") +
            ")"
          : "Parallel web search request failed.";
      throw new WebSearchError(
        scrubSearchError(error, fallback, apiKey),
        "WEB_PROVIDER_ERROR",
        { cause: error },
      );
    }

    const sources: WebSearchSource[] = [];
    const seen = new Set<string>();
    for (const item of response.results ?? []) {
      const url = typeof item.url === "string" ? item.url.trim() : "";
      if (!url || seen.has(url)) continue;
      seen.add(url);

      const compactSnippet = item.excerpts
        .map((excerpt) => excerpt.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join(" ... ");
      const snippet =
        compactSnippet.length > maxCharsPerResult
          ? compactSnippet.slice(0, maxCharsPerResult).trimEnd() + "..."
          : compactSnippet;

      sources.push({
        url,
        ...(item.title && item.title.trim() ? { title: item.title.trim() } : {}),
        ...(snippet ? { snippet } : {}),
        ...(item.publish_date && item.publish_date.trim()
          ? { publishedAt: item.publish_date.trim() }
          : {}),
      });
    }

    return {
      sources,
      truncated: false,
    };
  }
}

export function resolveConfiguredWebSearchProvider(
  env: NodeJS.ProcessEnv = process.env,
): WebSearchProvider {
  const apiKey = env.PARALLEL_API_KEY?.trim() ?? "";
  if (!apiKey) {
    return {
      id: "parallel",
      available: () => false,
      async search() {
        throw new WebSearchError(
          "Missing PARALLEL_API_KEY environment variable on the server.",
          "WEB_PROVIDER_CREDENTIAL_MISSING",
        );
      },
    };
  }

  return new ParallelWebSearchProvider({
    apiKey,
    baseURL: env.PARALLEL_BASE_URL?.trim() || undefined,
    mode: resolveParallelSearchMode(env),
    maxResults: resolveWebSearchMaxResults(env),
    maxCharsTotal: resolvePositiveEnvInt(
      env.WEB_SEARCH_MAX_CHARS_TOTAL,
      WEB_SEARCH_MAX_CHARS_TOTAL,
    ),
    maxCharsPerResult: resolvePositiveEnvInt(
      env.WEB_SEARCH_MAX_CHARS_PER_RESULT,
      WEB_SEARCH_MAX_CHARS_PER_RESULT,
    ),
  });
}
