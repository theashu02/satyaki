import { describe, expect, it } from "bun:test";
import type { WebSearchProvider } from "@satyaki/ai";
import type { CompareEvent } from "@satyaki/types";
import { streamCompare } from "./compare.service.js";

describe("streamCompare service", () => {
  it("streams 3 mock candidates and produces a blind judge verdict", async () => {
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
    const judgeResult = events.find((e) => e.event === "judge_result");
    const terminalEvent = events[events.length - 1];

    expect(doneEvents).toHaveLength(3);
    expect(judgeResult).toBeDefined();
    expect(terminalEvent?.event).toBe("done");
  });

  it("skips blind judge workflow when only 1 model is requested", async () => {
    const controller = new AbortController();
    const events: CompareEvent[] = [];

    for await (const event of streamCompare({
      input: {
        prompt: "Single model question",
        models: ["google/gemini-2.5-flash-lite"],
      },
      signal: controller.signal,
      isMock: true,
    })) {
      events.push(event);
    }

    expect(events.some((e) => e.event === "model_done")).toBe(true);
    expect(events.some((e) => e.event === "judge_start")).toBe(false);
    expect(events.some((e) => e.event === "judge_result")).toBe(false);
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

    expect(events.some((e) => e.event === "judge_result")).toBe(false);
    expect(events.some((e) => e.event === "done")).toBe(false);
  });

  it("emits no search events when webSearch is disabled", async () => {
    const controller = new AbortController();
    const events: CompareEvent[] = [];

    for await (const event of streamCompare({
      input: {
        prompt: "Explain React hooks",
        models: ["google/gemini-2.5-flash-lite"],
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

    for await (const event of streamCompare({
      input: {
        prompt: "Latest TypeScript release notes",
        models: ["google/gemini-2.5-flash-lite"],
        webSearch: true,
      },
      signal: controller.signal,
      isMock: true,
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
        models: ["google/gemini-2.5-flash-lite"],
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
        models: ["google/gemini-2.5-flash-lite"],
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
        models: ["google/gemini-2.5-flash-lite"],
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
    expect(events.some((e) => e.event === "judge_result")).toBe(false);
  });
});
