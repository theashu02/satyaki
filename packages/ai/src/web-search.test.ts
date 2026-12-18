import { describe, expect, it } from "bun:test";
import type { SearchParams, SearchResult } from "parallel-web/resources/top-level";
import {
  ParallelWebSearchProvider,
  WebSearchError,
  cleanSearchPromptText,
  executeWebSearch,
  formatWebSearchPromptContext,
  parseSearchQueries,
  prepareSearchQueries,
  resolveConfiguredWebSearchProvider,
  resolveParallelSearchMode,
  type ParallelSearchClient,
} from "@satyaki/ai/web-search";

describe("Parallel web-search service", () => {
  it("cleans @Web Search prefix and derives concise keyword queries without duplicating single identical objective", () => {
    expect(cleanSearchPromptText("  @Web Search   latest TypeScript 7 notes ")).toBe(
      "latest TypeScript 7 notes",
    );
    expect(prepareSearchQueries("@Web Search Next.js 16 caching")).toEqual({
      queries: ["Next.js 16 caching"],
    });

    const conversational = prepareSearchQueries(
      "Can you please explain what changed in TypeScript 5.8 isolated declarations and modules?",
      3,
    );
    expect(conversational.objective).toBe(
      "Can you please explain what changed in TypeScript 5.8 isolated declarations and modules?",
    );
    expect(conversational.queries[0]).not.toBe(conversational.objective);
    expect(conversational.queries[0]!.split(/\s+/).length).toBeLessThanOrEqual(6);

    const multiClause = prepareSearchQueries(
      "Bun 1.4 release notes; Vite 7 bundler benchmarks; React 19 compiler status",
      2,
    );
    expect(multiClause.queries).toHaveLength(2);
    expect(parseSearchQueries([" a ", "a", " b "], 4)).toEqual(["a", "b"]);
    expect(() => parseSearchQueries([], 4)).toThrow(WebSearchError);
    expect(() => parseSearchQueries(["a", "b", "c"], 2)).toThrow(WebSearchError);
  });

  it("calls Parallel SDK client.search once with bounded excerpt sizes and maps structured results", async () => {
    const calls: Array<{ body: SearchParams; signalAborted?: boolean }> = [];
    const mockClient: ParallelSearchClient = {
      async search(body, options): Promise<SearchResult> {
        calls.push({ body, signalAborted: options?.signal?.aborted });
        return {
          search_id: "search_123",
          session_id: "session_123",
          results: [
            {
              url: "https://parallel.ai/docs",
              title: "Parallel Docs",
              publish_date: "2026-12-01",
              excerpts: ["Fast structured search.", "Low token overhead."],
            },
            {
              url: "https://parallel.ai/docs",
              title: "Duplicate URL",
              excerpts: ["Should be skipped"],
            },
            {
              url: "https://nextjs.org/docs",
              title: "Next.js Docs",
              excerpts: ["Caching and server actions."],
            },
          ],
        };
      },
    };

    const provider = new ParallelWebSearchProvider({
      apiKey: "parallel_secret_key_123",
      mode: "fast",
      maxResults: 5,
      maxCharsTotal: 2500,
      maxCharsPerResult: 400,
      client: mockClient,
    });

    const data = await executeWebSearch({
      queries: ["Parallel search API", "Next.js docs"],
      objective: "Compare structured web search documentation",
      provider,
      maxResults: 5,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toEqual({
      search_queries: ["Parallel search API", "Next.js docs"],
      objective: "Compare structured web search documentation",
      mode: "fast",
      max_chars_total: 2500,
      advanced_settings: {
        max_results: 5,
        excerpt_settings: { max_chars_per_result: 400 },
      },
    });
    expect(data.provider).toBe("parallel");
    expect(data.truncated).toBe(false);
    expect(data.sources).toEqual([
      {
        url: "https://parallel.ai/docs",
        title: "Parallel Docs",
        snippet: "Fast structured search. ... Low token overhead.",
        publishedAt: "2026-12-01",
      },
      {
        url: "https://nextjs.org/docs",
        title: "Next.js Docs",
        snippet: "Caching and server actions.",
      },
    ]);
  });

  it("caps oversized result arrays cleanly with truncated=true", async () => {
    const mockClient: ParallelSearchClient = {
      async search(): Promise<SearchResult> {
        return {
          search_id: "search_cap",
          session_id: "session_cap",
          results: [
            { url: "https://example.com/1", title: "One", excerpts: ["A"] },
            { url: "https://example.com/2", title: "Two", excerpts: ["B"] },
            { url: "https://example.com/3", title: "Three", excerpts: ["C"] },
          ],
        };
      },
    };

    const provider = new ParallelWebSearchProvider({
      apiKey: "test",
      client: mockClient,
    });
    const res = await executeWebSearch({
      queries: ["example"],
      provider,
      maxResults: 2,
    });

    expect(res.sources).toHaveLength(2);
    expect(res.truncated).toBe(true);
  });

  it("formats compact grounded context and handles empty search results without inventing sources", () => {
    const nonEmpty = formatWebSearchPromptContext({
      queries: ["parallel sdk"],
      provider: "parallel",
      truncated: false,
      sources: [
        {
          url: "https://docs.parallel.ai/api-reference/search/web",
          title: "Parallel Search Web API",
          snippet: "Structured web search excerpts",
          publishedAt: "2026-12-01",
        },
      ],
    });
    expect(nonEmpty).toContain(
      "[1] [Parallel Search Web API](https://docs.parallel.ai/api-reference/search/web) [2026-12-01]: Structured web search excerpts",
    );
    expect(nonEmpty).toContain("Never invent unprovided URLs");

    const empty = formatWebSearchPromptContext({
      queries: ["nonexistent xyz"],
      sources: [],
      truncated: false,
      provider: "parallel",
    });
    expect(empty).toContain("No web results found.");
    expect(empty).not.toContain("https://");
  });

  it("redacts API keys on failure and converts aborts into WEB_ABORTED", async () => {
    const errorClient: ParallelSearchClient = {
      async search(): Promise<SearchResult> {
        throw new Error(
          "Rejected x-api-key: par_secret_token_999 for https://api.parallel.ai/v1/search?api_key=par_secret_token_999",
        );
      },
    };
    const errorProvider = new ParallelWebSearchProvider({
      apiKey: "par_secret_token_999",
      client: errorClient,
    });

    let failureMessage = "";
    try {
      await errorProvider.search({ query: "fail" });
    } catch (error) {
      failureMessage = error instanceof Error ? error.message : String(error);
    }
    expect(failureMessage).not.toContain("par_secret_token_999");
    expect(failureMessage).toContain("[redacted]");

    const controller = new AbortController();
    controller.abort();
    await expect(
      errorProvider.search({ query: "aborted" }, controller.signal),
    ).rejects.toMatchObject({ code: "WEB_ABORTED" });
  });

  it("resolves Parallel provider from env or fails loudly when PARALLEL_API_KEY is missing", async () => {
    expect(resolveParallelSearchMode({ PARALLEL_SEARCH_MODE: "turbo" })).toBe(
      "turbo",
    );
    expect(resolveParallelSearchMode({})).toBe("fast");

    const configured = resolveConfiguredWebSearchProvider({
      PARALLEL_API_KEY: "par_env_key",
      PARALLEL_SEARCH_MODE: "basic",
    });
    expect(configured.id).toBe("parallel");
    expect(configured.available()).toBe(true);

    const missing = resolveConfiguredWebSearchProvider({});
    expect(missing.id).toBe("parallel");
    expect(missing.available()).toBe(false);
    await expect(missing.search({ query: "q" })).rejects.toMatchObject({
      code: "WEB_PROVIDER_CREDENTIAL_MISSING",
    });
  });
});
