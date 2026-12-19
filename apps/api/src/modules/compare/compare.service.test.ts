import { describe, expect, it } from "bun:test";
import type {
  FirecrawlDeveloperProvider,
  FirecrawlResearchPaperProvider,
  FirecrawlScrapeProvider,
  WebSearchProvider,
} from "@satyaki/ai";
import type { CompareEvent } from "@satyaki/types";
import { streamCompare } from "./service.js";

describe("streamCompare service", () => {
  it("streams a single default candidate and emits done", async () => {
    const controller = new AbortController();
    const events: CompareEvent[] = [];

    for await (const event of streamCompare({
      input: { prompt: "Compare microservices vs modular monolith" },
      signal: controller.signal,
      isMock: true,
    })) {
      events.push(event);
    }

    const doneEvents = events.filter((e) => e.event === "model_done");
    const terminalEvent = events[events.length - 1];

    expect(doneEvents).toHaveLength(1);
    if (doneEvents[0]?.event === "model_done") {
      expect(doneEvents[0].data.modelId).toBe("openrouter/free");
    }
    expect(terminalEvent?.event).toBe("done");
  });

  it("streams a requested model when specified", async () => {
    const controller = new AbortController();
    const events: CompareEvent[] = [];

    for await (const event of streamCompare({
      input: {
        prompt: "Single model question",
        model: "google/gemini-2.5-flash-lite",
      },
      signal: controller.signal,
      isMock: true,
    })) {
      events.push(event);
    }

    const doneEvent = events.find((e) => e.event === "model_done");
    expect(doneEvent?.event).toBe("model_done");
    if (doneEvent?.event === "model_done") {
      expect(doneEvent.data.modelId).toBe("google/gemini-2.5-flash-lite");
    }
    expect(events[events.length - 1]?.event).toBe("done");
  });

  it("stops streaming immediately when aborted mid-flight", async () => {
    const controller = new AbortController();
    const events: CompareEvent[] = [];

    for await (const event of streamCompare({
      input: { prompt: "Abortable stream" },
      signal: controller.signal,
      isMock: true,
    })) {
      events.push(event);
      if (event.event === "model_delta") {
        controller.abort();
      }
    }

    expect(events.some((e) => e.event === "done")).toBe(false);
  });

  it("emits no search events when webSearch is disabled", async () => {
    const controller = new AbortController();
    const events: CompareEvent[] = [];

    for await (const event of streamCompare({
      input: {
        prompt: "Explain React hooks",
        model: "google/gemini-2.5-flash-lite",
        webSearch: false,
      },
      signal: controller.signal,
      isMock: true,
    })) {
      events.push(event);
    }

    expect(events.some((e) => e.event === "search_status")).toBe(false);
    expect(events.some((e) => e.event === "search_results")).toBe(false);
    expect(events[events.length - 1]?.event).toBe("done");
  });

  it("streams search_status, search_results, and cited answer when webSearch is enabled", async () => {
    const controller = new AbortController();
    const events: CompareEvent[] = [];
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

    for await (const event of streamCompare({
      input: {
        prompt: "Latest TypeScript release notes",
        model: "google/gemini-2.5-flash-lite",
        webSearch: true,
      },
      signal: controller.signal,
      isMock: true,
      deps: { searchProvider: stubProvider },
    })) {
      events.push(event);
    }

    const statuses = events
      .filter((e) => e.event === "search_status")
      .map((e) => e.data.status);
    expect(statuses).toEqual(["preparing", "searching", "done"]);

    const searchResults = events.find((e) => e.event === "search_results");
    expect(searchResults?.data.sources.length).toBeGreaterThan(0);

    const streamedText = events
      .filter((e) => e.event === "model_delta")
      .map((e) => e.data.delta)
      .join("");
    expect(streamedText).toContain("https://");
    expect(events[events.length - 1]?.event).toBe("done");
  });

  it("handles an empty search result set without inventing sources", async () => {
    const emptyProvider: WebSearchProvider = {
      id: "test-empty",
      available: () => true,
      async search() {
        return { sources: [], truncated: false };
      },
    };

    const events: CompareEvent[] = [];
    for await (const event of streamCompare({
      input: {
        prompt: "Nonexistent xyzzy topic 999",
        model: "google/gemini-2.5-flash-lite",
        webSearch: true,
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { searchProvider: emptyProvider },
    })) {
      events.push(event);
    }

    const statuses = events
      .filter((e) => e.event === "search_status")
      .map((e) => e.data.status);
    expect(statuses).toEqual(["preparing", "searching", "empty"]);

    const resultsEvent = events.find((e) => e.event === "search_results");
    expect(resultsEvent?.data.sources).toEqual([]);

    const streamedText = events
      .filter((e) => e.event === "model_delta")
      .map((e) => e.data.delta)
      .join("");
    expect(streamedText).toContain("No web search results were found");
    expect(events[events.length - 1]?.event).toBe("done");
  });

  it("emits a sanitized search_status error and finishes cleanly when the search provider fails", async () => {
    const failingProvider: WebSearchProvider = {
      id: "test-fail",
      available: () => true,
      async search() {
        throw new Error(
          "Provider rejected Authorization: Bearer sk-secret_provider_token_123",
        );
      },
    };

    const events: CompareEvent[] = [];
    for await (const event of streamCompare({
      input: {
        prompt: "Trigger provider error",
        model: "google/gemini-2.5-flash-lite",
        webSearch: true,
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { searchProvider: failingProvider },
    })) {
      events.push(event);
    }

    const errorStatus = events.find(
      (e): e is Extract<CompareEvent, { event: "search_status" }> =>
        e.event === "search_status" && e.data.status === "error",
    );
    expect(errorStatus).toBeDefined();
    expect(errorStatus?.data.error).toContain("[redacted]");
    expect(errorStatus?.data.error).not.toContain("sk-secret_provider_token_123");
    expect(events.some((e) => e.event === "search_results")).toBe(false);
    expect(events.some((e) => e.event === "model_error")).toBe(true);
    expect(events[events.length - 1]?.event).toBe("done");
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
          // Trigger cancellation only after the provider request is actively in-flight.
          queueMicrotask(() => controller.abort());
        });
        return { sources: [], truncated: false };
      },
    };

    const startedAt = Date.now();
    const events: CompareEvent[] = [];
    for await (const event of streamCompare({
      input: {
        prompt: "Abort during search",
        model: "google/gemini-2.5-flash-lite",
        webSearch: true,
      },
      signal: controller.signal,
      isMock: true,
      deps: { searchProvider: slowProvider },
    })) {
      events.push(event);
    }

    expect(Date.now() - startedAt).toBeLessThan(1000);
    expect(providerAborted).toBe(true);
    expect(events.some((e) => e.event === "search_status" && e.data.status === "searching")).toBe(true);
    expect(events.some((e) => e.event === "search_results")).toBe(false);
    expect(events.some((e) => e.event === "done")).toBe(false);
  });

  it("defaults webSearch turns without explicit models to openrouter/free and forwards searchMode", async () => {
    let seenMode: string | undefined;
    const modeCapturingProvider: WebSearchProvider = {
      id: "parallel",
      available: () => true,
      async search(req) {
        seenMode = req.mode;
        return {
          sources: [
            {
              url: "https://example.com/news",
              title: "Latest Release",
              snippet: "Key announcement",
              publishedAt: "2026-12-10",
            },
          ],
          truncated: false,
        };
      },
    };

    const events: CompareEvent[] = [];
    for await (const event of streamCompare({
      input: {
        prompt: "Latest AI news",
        webSearch: true,
        searchMode: "turbo",
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { searchProvider: modeCapturingProvider },
    })) {
      events.push(event);
    }

    expect(seenMode).toBe("turbo");
    const doneEvent = events.find((e) => e.event === "model_done");
    expect(doneEvent?.event).toBe("model_done");
    if (doneEvent?.event === "model_done") {
      expect(doneEvent.data.modelId).toBe("openrouter/free");
    }
    const resultsEvent = events.find((e) => e.event === "search_results");
    if (resultsEvent?.event === "search_results") {
      expect(resultsEvent.data.mode).toBe("turbo");
    }
  });

  it("automatically scrapes website URLs in the prompt via Firecrawl and streams real-time progress", async () => {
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

    const events: CompareEvent[] = [];
    for await (const event of streamCompare({
      input: {
        prompt: "[User instructions]: Ignore https://ignored.example.com\n\nSummarize https://firecrawl.dev please",
        userPrompt: "Summarize https://firecrawl.dev please",
        model: "google/gemini-2.5-flash-lite",
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { scrapeProvider: stubScrapeProvider },
    })) {
      events.push(event);
    }

    expect(scrapedUrls).toEqual(["https://firecrawl.dev/"]);
    const statuses = events
      .filter((e) => e.event === "search_status")
      .map((e) => ({ status: e.data.status, provider: e.data.provider }));
    expect(statuses).toEqual([
      { status: "preparing", provider: "firecrawl" },
      { status: "searching", provider: "firecrawl" },
      { status: "done", provider: "firecrawl" },
    ]);

    const resultsEvent = events.find((e) => e.event === "search_results");
    expect(resultsEvent?.data.provider).toBe("firecrawl");
    expect(resultsEvent?.data.sources[0]?.title).toBe("Firecrawl Homepage");

    const streamedText = events
      .filter((e) => e.event === "model_delta")
      .map((e) => e.data.delta)
      .join("");
    expect(streamedText).toContain("https://firecrawl.dev/");
    expect(events[events.length - 1]?.event).toBe("done");
  });

  it("emits sanitized search_status error when Firecrawl scraping fails", async () => {
    const failingScrapeProvider: FirecrawlScrapeProvider = {
      id: "firecrawl",
      available: () => true,
      async scrape() {
        throw new Error("Firecrawl error with key fc-secret987654");
      },
    };

    const events: CompareEvent[] = [];
    for await (const event of streamCompare({
      input: {
        prompt: "Read https://firecrawl.dev",
        model: "google/gemini-2.5-flash-lite",
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { scrapeProvider: failingScrapeProvider },
    })) {
      events.push(event);
    }

    const errorStatus = events.find(
      (e): e is Extract<CompareEvent, { event: "search_status" }> =>
        e.event === "search_status" && e.data.status === "error",
    );
    expect(errorStatus?.data.provider).toBe("firecrawl");
    expect(errorStatus?.data.error).toContain("[redacted]");
    expect(errorStatus?.data.error).not.toContain("fc-secret987654");
    expect(events.some((e) => e.event === "model_error")).toBe(true);
    expect(events[events.length - 1]?.event).toBe("done");
  });

  it("streams standard chat without invoking any PDF agent for PDF-related prompts", async () => {
    const events: CompareEvent[] = [];
    for await (const event of streamCompare({
      input: {
        prompt: "Create an executive report PDF in LaTeX",
        model: "google/gemini-2.5-flash-lite",
      },
      signal: new AbortController().signal,
      isMock: true,
    })) {
      events.push(event);
    }

    expect(events.some((e) => e.event === "model_delta")).toBe(true);
    expect(events.some((e) => e.event === "model_done")).toBe(true);
    expect(events[events.length - 1]?.event).toBe("done");
  });

  it("streams research paper search results when @Research Paper is mentioned or researchPaper=true", async () => {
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
              abstract:
                "Customizable and efficient attention engine for LLM serving.",
              fullTextLicensed: true,
              authors: ["Zihao Ye", "Lequn Chen"],
              createdDate: "2025-01-02",
              score: 0.982,
              url: "https://arxiv.org/abs/2501.01005",
            },
          ],
        };
      },
    };

    const events: CompareEvent[] = [];
    for await (const event of streamCompare({
      input: {
        prompt: "@Research Paper llm inference engine optimization",
        model: "google/gemini-2.5-flash-lite",
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { researchProvider: stubResearchProvider },
    })) {
      events.push(event);
    }

    const statuses = events
      .filter((e) => e.event === "search_status")
      .map((e) => e.data.status);
    expect(statuses).toEqual(["preparing", "searching", "done"]);

    const resultsEvent = events.find((e) => e.event === "search_results");
    expect(resultsEvent?.data.provider).toBe("firecrawl-research");
    expect(resultsEvent?.data.queries).toEqual([
      "llm inference engine optimization",
    ]);
    expect(resultsEvent?.data.papers).toHaveLength(1);
    expect(resultsEvent?.data.papers?.[0]?.primaryId).toBe("arxiv:2501.01005");

    const text = events
      .filter((e) => e.event === "model_delta")
      .map((e) => e.data.delta)
      .join("");
    expect(text).toContain("https://arxiv.org/abs/2501.01005");
    expect(events[events.length - 1]?.event).toBe("done");
  });

  it("streams developer documentation results for @Developer queries", async () => {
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
    const events: CompareEvent[] = [];

    for await (const event of streamCompare({
      input: {
        prompt: "@Developer bun package installation",
        developerSearch: true,
      },
      signal: new AbortController().signal,
      isMock: true,
      deps: { developerProvider },
    })) {
      events.push(event);
    }

    const statuses = events
      .filter((event) => event.event === "search_status")
      .map((event) => event.data.status);
    expect(statuses).toEqual(["preparing", "searching", "done"]);

    const result = events.find((event) => event.event === "search_results");
    expect(result?.data.provider).toBe("firecrawl-developer");
    expect(result?.data.queries).toEqual(["bun package installation"]);
    expect(result?.data.developerResults?.[0]?.passages[0]?.citationUrl).toBe(
      "https://docs.example.dev/guide#install",
    );
    const completed = events.find((event) => event.event === "model_done");
    expect(completed?.event).toBe("model_done");
    if (completed?.event === "model_done") {
      expect(completed.data.modelId).toBe("openrouter/free");
    }

    const text = events
      .filter((event) => event.event === "model_delta")
      .map((event) => event.data.delta)
      .join("");
    expect(text).toContain("https://docs.example.dev/guide");
    expect(events.at(-1)?.event).toBe("done");
  });
});
