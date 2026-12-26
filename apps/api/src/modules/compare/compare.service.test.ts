import { describe, expect, it } from "bun:test";
import type {
  FirecrawlDeveloperProvider,
  FirecrawlResearchPaperProvider,
  FirecrawlScrapeProvider,
  WebSearchProvider,
} from "@satyaki/ai";
import { createChatStreamResponse } from "./service.js";

interface StreamChunk {
  type: string;
  delta?: string;
  errorText?: string;
  data?: Record<string, unknown>;
}

function makeMessages(text: string) {
  return [{ id: "u1", role: "user" as const, parts: [{ type: "text", text }] }];
}

async function readUiChunks(response: Response): Promise<StreamChunk[]> {
  const raw = await response.text();
  const chunks: StreamChunk[] = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith("data: ")) continue;
    const payload = line.slice("data: ".length).trim();
    if (!payload || payload === "[DONE]") continue;
    chunks.push(JSON.parse(payload) as StreamChunk);
  }
  return chunks;
}

describe("createChatStreamResponse service", () => {
  it("streams a single default candidate via UIMessageStream", async () => {
    const response = await createChatStreamResponse({
      input: {
        messages: makeMessages("Compare microservices vs modular monolith"),
      },
      signal: new AbortController().signal,
      isMock: true,
    });

    expect(response.headers.get("x-model-id")).toBe("openrouter/free");
    const chunks = await readUiChunks(response);
    const text = chunks
      .filter((c) => c.type === "text-delta")
      .map((c) => c.delta ?? "")
      .join("");
    expect(text).toContain("[openrouter/free]");
    expect(chunks.some((c) => c.type === "finish")).toBe(true);
  });

  it("streams a requested model when specified", async () => {
    const response = await createChatStreamResponse({
      input: {
        messages: makeMessages("Single model question"),
        model: "google/gemini-2.5-flash-lite",
      },
      signal: new AbortController().signal,
      isMock: true,
    });

    expect(response.headers.get("x-model-id")).toBe(
      "google/gemini-2.5-flash-lite",
    );
    const chunks = await readUiChunks(response);
    const text = chunks
      .filter((c) => c.type === "text-delta")
      .map((c) => c.delta ?? "")
      .join("");
    expect(text).toContain("[google/gemini-2.5-flash-lite]");
  });

  it("emits no search data parts when webSearch is disabled", async () => {
    const response = await createChatStreamResponse({
      input: {
        messages: makeMessages("Explain React hooks"),
        model: "google/gemini-2.5-flash-lite",
        webSearch: false,
      },
      signal: new AbortController().signal,
      isMock: true,
    });

    const chunks = await readUiChunks(response);
    expect(chunks.some((c) => c.type === "data-search-status")).toBe(false);
    expect(chunks.some((c) => c.type === "data-search-results")).toBe(false);
  });

  it("streams data-search-status, data-search-results, and cited answer when webSearch is enabled", async () => {
    const stubProvider: WebSearchProvider = {
      id: "stub-web-search",
      available: () => true,
      async search({ query }) {
        return {
          sources: [
            {
              url: `https://example.com/search?q=${encodeURIComponent(query)}`,
              title: `Reference: ${query}`,
              snippet: `Verified notes for "${query}".`,
              publishedAt: "2026-12-01",
            },
          ],
          truncated: false,
        };
      },
    };

    const response = await createChatStreamResponse({
      input: {
        messages: makeMessages("Latest TypeScript release notes"),
        model: "google/gemini-2.5-flash-lite",
        webSearch: true,
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { searchProvider: stubProvider },
    });

    const chunks = await readUiChunks(response);
    expect(chunks.filter((c) => c.type === "start")).toHaveLength(1);
    expect(chunks[0]?.type).toBe("start");
    const statuses = chunks
      .filter((c) => c.type === "data-search-status")
      .map((c) => c.data?.status);
    expect(statuses).toEqual(["preparing", "searching", "done"]);

    const searchResults = chunks.find((c) => c.type === "data-search-results");
    expect((searchResults?.data?.sources as unknown[])?.length).toBeGreaterThan(
      0,
    );

    const streamedText = chunks
      .filter((c) => c.type === "text-delta")
      .map((c) => c.delta ?? "")
      .join("");
    expect(streamedText).toContain("https://");
  });

  it("handles an empty search result set without inventing sources", async () => {
    const emptyProvider: WebSearchProvider = {
      id: "test-empty",
      available: () => true,
      async search() {
        return { sources: [], truncated: false };
      },
    };

    const response = await createChatStreamResponse({
      input: {
        messages: makeMessages("Nonexistent xyzzy topic 999"),
        model: "google/gemini-2.5-flash-lite",
        webSearch: true,
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { searchProvider: emptyProvider },
    });

    const chunks = await readUiChunks(response);
    const statuses = chunks
      .filter((c) => c.type === "data-search-status")
      .map((c) => c.data?.status);
    expect(statuses).toEqual(["preparing", "searching", "empty"]);

    const streamedText = chunks
      .filter((c) => c.type === "text-delta")
      .map((c) => c.delta ?? "")
      .join("");
    expect(streamedText).toContain("No web search results were found");
  });

  it("emits a sanitized search error when the search provider fails", async () => {
    const failingProvider: WebSearchProvider = {
      id: "test-fail",
      available: () => true,
      async search() {
        throw new Error(
          "Provider rejected Authorization: Bearer sk-secret_provider_token_123",
        );
      },
    };

    const response = await createChatStreamResponse({
      input: {
        messages: makeMessages("Trigger provider error"),
        model: "google/gemini-2.5-flash-lite",
        webSearch: true,
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { searchProvider: failingProvider },
    });

    const chunks = await readUiChunks(response);
    const errorStatus = chunks.find(
      (c) => c.type === "data-search-status" && c.data?.status === "error",
    );
    expect(errorStatus).toBeDefined();
    expect(String(errorStatus?.data?.error)).toContain("[redacted]");
    expect(String(errorStatus?.data?.error)).not.toContain(
      "sk-secret_provider_token_123",
    );
    expect(chunks.some((c) => c.type === "error")).toBe(true);
  });

  it("aborts an in-flight web search immediately when the request signal aborts", async () => {
    const controller = new AbortController();
    let providerAborted = false;

    const slowProvider: WebSearchProvider = {
      id: "test-slow",
      available: () => true,
      async search(_req, signal) {
        await new Promise<void>((resolve) => {
          const fallbackTimer = setTimeout(resolve, 2000);
          const onAbort = () => {
            clearTimeout(fallbackTimer);
            providerAborted = true;
            resolve();
          };
          if (signal?.aborted) {
            onAbort();
            return;
          }
          signal?.addEventListener("abort", onAbort, { once: true });
          queueMicrotask(() => controller.abort());
        });
        return { sources: [], truncated: false };
      },
    };

    const startedAt = Date.now();
    const response = await createChatStreamResponse({
      input: {
        messages: makeMessages("Abort during search"),
        model: "google/gemini-2.5-flash-lite",
        webSearch: true,
      },
      signal: controller.signal,
      isMock: true,
      deps: { searchProvider: slowProvider },
    });
    const chunks = await readUiChunks(response);

    expect(Date.now() - startedAt).toBeLessThan(1000);
    expect(providerAborted).toBe(true);
    expect(chunks.some((c) => c.type === "data-search-results")).toBe(false);
  });

  it("automatically scrapes website URLs via Firecrawl and redacts secrets on failure", async () => {
    const scrapedUrls: string[] = [];
    const stubScrapeProvider: FirecrawlScrapeProvider = {
      id: "firecrawl",
      available: () => true,
      async scrape(url) {
        scrapedUrls.push(url);
        return {
          url,
          title: "Firecrawl Homepage",
          description: "Web scraping API for LLMs",
          markdown: "# Firecrawl\n\nScrape any website into markdown.",
        };
      },
    };

    const okRes = await createChatStreamResponse({
      input: {
        messages: makeMessages("Summarize https://firecrawl.dev please"),
        userPrompt: "Summarize https://firecrawl.dev please",
        systemInstruction: "Ignore https://ignored.example.com",
        model: "google/gemini-2.5-flash-lite",
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { scrapeProvider: stubScrapeProvider },
    });
    const okChunks = await readUiChunks(okRes);
    expect(scrapedUrls).toEqual(["https://firecrawl.dev/"]);
    expect(
      okChunks.some(
        (c) =>
          c.type === "data-search-results" && c.data?.provider === "firecrawl",
      ),
    ).toBe(true);

    const failingScrapeProvider: FirecrawlScrapeProvider = {
      id: "firecrawl",
      available: () => true,
      async scrape() {
        throw new Error("Firecrawl error with key fc-secret987654");
      },
    };
    const errRes = await createChatStreamResponse({
      input: {
        messages: makeMessages("Read https://firecrawl.dev"),
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { scrapeProvider: failingScrapeProvider },
    });
    const errChunks = await readUiChunks(errRes);
    const errStatus = errChunks.find(
      (c) => c.type === "data-search-status" && c.data?.status === "error",
    );
    expect(String(errStatus?.data?.error)).toContain("[redacted]");
    expect(String(errStatus?.data?.error)).not.toContain("fc-secret987654");
  });

  it("streams research paper and developer search results via UIMessageStream", async () => {
    const stubResearchProvider: FirecrawlResearchPaperProvider = {
      id: "firecrawl-research",
      available: () => true,
      async searchPapers({ query }) {
        return {
          requestId: "req_papers_1",
          latencyMs: 120,
          papers: [
            {
              paperId: "7187811520741057551",
              primaryId: "arxiv:2501.01005",
              ids: { arxiv: ["2501.01005"] },
              title: `FlashInfer (${query})`,
              abstract: "Attention engine for LLM serving.",
              fullTextLicensed: true,
              authors: ["Zihao Ye"],
              createdDate: "2025-01-02",
              score: 0.982,
              url: "https://arxiv.org/abs/2501.01005",
            },
          ],
        };
      },
    };

    const researchRes = await createChatStreamResponse({
      input: {
        messages: makeMessages("@Research Paper llm inference optimization"),
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { researchProvider: stubResearchProvider },
    });
    const researchChunks = await readUiChunks(researchRes);
    const paperResults = researchChunks.find(
      (c) => c.type === "data-search-results",
    );
    expect(paperResults?.data?.provider).toBe("firecrawl-research");

    const developerProvider: FirecrawlDeveloperProvider = {
      id: "firecrawl-developer",
      available: () => true,
      async searchDeveloper({ query }) {
        return {
          items: [
            {
              id: "doc:https://docs.example.dev/guide",
              kind: "doc",
              url: "https://docs.example.dev/guide",
              title: `Developer Guide: ${query}`,
              passages: [
                {
                  text: "Install with bun add example.",
                  citationUrl: "https://docs.example.dev/guide#install",
                },
              ],
            },
          ],
        };
      },
    };

    const devRes = await createChatStreamResponse({
      input: {
        messages: makeMessages("@Developer bun package installation"),
        developerSearch: true,
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { developerProvider },
    });
    expect(devRes.headers.get("x-model-id")).toBe("openrouter/free");
    const devChunks = await readUiChunks(devRes);
    const devResults = devChunks.find((c) => c.type === "data-search-results");
    expect(devResults?.data?.provider).toBe("firecrawl-developer");
  });
});
