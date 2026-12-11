import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Provider } from "react-redux";
import {
  CLOUDFLARE_FLUX_MODEL_ID,
  OPENROUTER_FREE_MODEL_ID,
  PARALLEL_WEB_SEARCH_MODE_OPTIONS,
} from "../lib/arena/constants";
import { serializeConversationsForStorage } from "../lib/gemini/workspaceStorage";
import { makeStore } from "../store";
import arenaConfigReducer from "../store/arenaConfigSlice";
import arenaStreamReducer, {
  finishStream,
  setWebSearchResults,
  setWebSearchStatus,
  startStream,
} from "../store/arenaStreamSlice";
import composerReducer, {
  setActiveTool,
  setWebSearchMode,
} from "../store/composerSlice";
import conversationsReducer, {
  appendConversationTurn,
  setAssistantWebSearchResults,
  setAssistantWebSearchStatus,
  stopAllStreamingMessages,
} from "../store/conversationsSlice";
import {
  WebSearchCard,
  safeWebHref,
  sourceDisplayLabel,
} from "../components/gemini/chat/webSearchCard";
import { MarkdownContent } from "../components/arena/MarkdownContent";
import { ModelPickerMenu } from "../components/gemini/composer/modelPickerMenu";
import { parseCompareEvent } from "./queries/compare";
import {
  buildImageGenerationPrompt,
  buildPendingAssistantMessage,
  buildPromptWithContext,
  cleanSearchQueryText,
  createPendingWebSearchState,
  resolveTurnTarget,
} from "./compareStreamHelpers";

describe("compareStreamHelpers", () => {
  test("resolveTurnTarget locks Create Image turns to single FLUX mode even when arena mode is selected", () => {
    const target = resolveTurnTarget({
      isImageTurn: true,
      responseMode: "arena",
      singleModelId: "model-a",
      arenaModels: ["model-a", "model-b", "model-c"],
    });

    expect(target.isArenaTurn).toBe(false);
    expect(target.singleModelId).toBe(CLOUDFLARE_FLUX_MODEL_ID);
    expect(target.modelsToRun).toEqual([CLOUDFLARE_FLUX_MODEL_ID]);
  });

  test("resolveTurnTarget preserves single and 3-model arena chat targets", () => {
    const singleTarget = resolveTurnTarget({
      isImageTurn: false,
      responseMode: "single",
      singleModelId: "model-a",
      arenaModels: ["model-a", "model-b", "model-c"],
    });
    expect(singleTarget.isArenaTurn).toBe(false);
    expect(singleTarget.singleModelId).toBe("model-a");
    expect(singleTarget.modelsToRun).toEqual(["model-a"]);

    const arenaTarget = resolveTurnTarget({
      isImageTurn: false,
      responseMode: "arena",
      singleModelId: "model-a",
      arenaModels: ["model-a", "model-b", "model-c"],
    });
    expect(arenaTarget.isArenaTurn).toBe(true);
    expect(arenaTarget.singleModelId).toBeUndefined();
    expect(arenaTarget.modelsToRun).toEqual(["model-a", "model-b", "model-c"]);

    const webSearchTarget = resolveTurnTarget({
      isImageTurn: false,
      isWebSearchTurn: true,
      responseMode: "arena",
      singleModelId: "model-a",
      arenaModels: ["model-a", "model-b", "model-c"],
    });
    expect(webSearchTarget.isArenaTurn).toBe(false);
    expect(webSearchTarget.singleModelId).toBe(OPENROUTER_FREE_MODEL_ID);
    expect(webSearchTarget.modelsToRun).toEqual([OPENROUTER_FREE_MODEL_ID]);

    const configOnWebSearch = arenaConfigReducer(
      undefined,
      setActiveTool("web-search"),
    );
    expect(configOnWebSearch.responseMode).toBe("single");
    expect(configOnWebSearch.singleModelId).toBe(OPENROUTER_FREE_MODEL_ID);

    const composerTurbo = composerReducer(undefined, setWebSearchMode("turbo"));
    expect(composerTurbo.webSearchMode).toBe("turbo");
    expect(PARALLEL_WEB_SEARCH_MODE_OPTIONS.map((m) => m.id)).toEqual([
      "turbo",
      "fast",
      "basic",
      "advanced",
    ]);
  });

  test("buildPendingAssistantMessage initializes image state only for Create Image turns", () => {
    const imageMsg = buildPendingAssistantMessage({
      id: "msg-img-1",
      prompt: "a cobalt glass vase",
      createdAt: 1000,
      selectedModel: "neon",
      composerMode: "chat",
      toolId: "create-images",
      isImageTurn: true,
      isArenaTurn: false,
      singleModelId: CLOUDFLARE_FLUX_MODEL_ID,
      aspectRatio: "16:9",
      parentImageId: "img-prev",
    });

    expect(imageMsg.isStreaming).toBe(true);
    expect(imageMsg.isArena).toBe(false);
    expect(imageMsg.toolId).toBe("create-images");
    expect(imageMsg.generatedImage).toEqual({
      id: "msg-img-1",
      originalPrompt: "a cobalt glass vase",
      refinedPrompt: null,
      stage: "refining",
      imageUrl: null,
      key: null,
      error: null,
      aspectRatio: "16:9",
      parentImageId: "img-prev",
      sourceAttachmentName: undefined,
    });

    const chatMsg = buildPendingAssistantMessage({
      id: "msg-chat-1",
      prompt: "hello",
      createdAt: 1001,
      selectedModel: "neon",
      composerMode: "chat",
      toolId: null,
      isImageTurn: false,
      isArenaTurn: true,
      singleModelId: undefined,
    });

    expect(chatMsg.generatedImage).toBeUndefined();
    expect(chatMsg.isArena).toBe(true);
  });

  test("buildImageGenerationPrompt preserves follow-up context and uploaded image edits", () => {
    expect(
      buildImageGenerationPrompt({ prompt: "  a ceramic mug on wood  " }),
    ).toBe("a ceramic mug on wood");

    expect(
      buildImageGenerationPrompt({
        prompt: "make the background blue",
        previousImage: {
          id: "img-1",
          originalPrompt: "a white ceramic mug",
          refinedPrompt: "A crisp ceramic coffee mug on a sunny oak desk",
          stage: "complete",
          imageUrl: "http://localhost:9000/generated-images/test.jpg",
          key: "generations/test.jpg",
          error: null,
        },
      }),
    ).toContain("A crisp ceramic coffee mug on a sunny oak desk");

    expect(
      buildImageGenerationPrompt({
        prompt: "turn into neon noir poster",
        attachments: [
          {
            id: "att-1",
            name: "portrait.png",
            size: 1024,
            mimeType: "image/png",
            previewUrl: "blob:http://localhost/1",
          },
        ],
      }),
    ).toContain("portrait.png");
  });

  test("web search prompt helpers clean @Web Search mentions and initialize search state only when enabled", () => {
    expect(cleanSearchQueryText("  @Web Search   latest Next.js docs ")).toBe(
      "latest Next.js docs",
    );

    const promptText = buildPromptWithContext({
      userContent: "@Web Search latest Next.js docs",
      activeGem: null,
      customInstructions: "",
      toolUsed: "web-search",
    });
    expect(promptText).toBe("latest Next.js docs");
    expect(promptText).not.toContain("[Preferred tool focus:");

    const withSearch = buildPendingAssistantMessage({
      id: "msg-search",
      prompt: "latest Next.js docs",
      createdAt: 1000,
      selectedModel: "neon",
      composerMode: "chat",
      toolId: "web-search",
      isImageTurn: false,
      isWebSearchTurn: true,
      isArenaTurn: false,
      singleModelId: "openai/gpt-4o-mini",
    });
    expect(withSearch.webSearch).toEqual(createPendingWebSearchState());

    const withoutSearch = buildPendingAssistantMessage({
      id: "msg-plain",
      prompt: "hello",
      createdAt: 1001,
      selectedModel: "neon",
      composerMode: "chat",
      toolId: null,
      isImageTurn: false,
      isWebSearchTurn: false,
      isArenaTurn: false,
      singleModelId: "openai/gpt-4o-mini",
    });
    expect(withoutSearch.webSearch).toBeUndefined();
  });

  test("parseCompareEvent parses search_status and search_results SSE payloads", () => {
    const statusEvt = parseCompareEvent({
      event: "search_status",
      data: JSON.stringify({
        status: "searching",
        queries: ["bun sse"],
        provider: "parallel",
        mode: "turbo",
      }),
    });
    expect(statusEvt).toEqual({
      event: "search_status",
      data: {
        status: "searching",
        queries: ["bun sse"],
        provider: "parallel",
        mode: "turbo",
      },
    });

    const resultsEvt = parseCompareEvent({
      event: "search_results",
      data: JSON.stringify({
        queries: ["bun sse"],
        sources: [
          {
            url: "https://bun.sh/docs",
            title: "Bun Docs",
            snippet: "Fast JS runtime",
          },
        ],
        truncated: false,
        provider: "parallel",
        mode: "turbo",
      }),
    });
    expect(resultsEvt.event).toBe("search_results");
    if (resultsEvt.event === "search_results") {
      expect(resultsEvt.data.mode).toBe("turbo");
      expect(resultsEvt.data.sources[0]?.url).toBe("https://bun.sh/docs");
    }

    const edenDateConvertedEvt = parseCompareEvent({
      event: "search_results",
      data: {
        queries: ["spacex news"],
        sources: [
          {
            url: "https://example.com/spacex",
            title: "SpaceX Update",
            publishedAt: new Date("2026-12-10T00:00:00.000Z"),
          },
        ],
        truncated: false,
        provider: "parallel",
        mode: "turbo",
      },
    });
    expect(edenDateConvertedEvt.event).toBe("search_results");
    if (edenDateConvertedEvt.event === "search_results") {
      expect(edenDateConvertedEvt.data.sources[0]?.publishedAt).toBe(
        "2026-12-10",
      );
    }
  });

  test("Redux slices update webSearch state and clear loading status on cancellation", () => {
    let streamState = arenaStreamReducer(
      undefined,
      startStream({
        prompt: "search query",
        models: ["openai/gpt-4o-mini"],
        conversationId: "conv-1",
        messageId: "msg-a1",
        webSearch: createPendingWebSearchState(),
      }),
    );
    expect(streamState.webSearch?.status).toBe("preparing");

    streamState = arenaStreamReducer(
      streamState,
      setWebSearchStatus({ status: "searching", queries: ["search query"] }),
    );
    expect(streamState.webSearch?.status).toBe("searching");

    // Stopping mid-search clears isStreaming and cancels active webSearch
    const cancelledStream = arenaStreamReducer(streamState, finishStream());
    expect(cancelledStream.isStreaming).toBe(false);
    expect(cancelledStream.webSearch?.status).toBe("cancelled");

    const settledStream = arenaStreamReducer(
      streamState,
      setWebSearchResults({
        queries: ["search query"],
        sources: [{ url: "https://example.com", title: "Example" }],
        truncated: true,
      }),
    );
    expect(settledStream.webSearch?.status).toBe("done");
    expect(settledStream.webSearch?.truncated).toBe(true);

    let convState = conversationsReducer(
      undefined,
      appendConversationTurn({
        conversationId: "conv-sse-architecture",
        updatedAt: 2000,
        messages: [
          {
            id: "msg-ws-test",
            role: "assistant",
            content: "",
            createdAt: 2000,
            isStreaming: true,
            webSearch: createPendingWebSearchState(),
          },
        ],
      }),
    );
    convState = conversationsReducer(
      convState,
      setAssistantWebSearchStatus({
        conversationId: "conv-sse-architecture",
        messageId: "msg-ws-test",
        status: "searching",
        queries: ["q1"],
      }),
    );
    convState = conversationsReducer(
      convState,
      stopAllStreamingMessages(),
    );
    const stoppedMsg = convState.items
      .find((c) => c.id === "conv-sse-architecture")
      ?.messages.find((m) => m.id === "msg-ws-test");
    expect(stoppedMsg?.isStreaming).toBe(false);
    expect(stoppedMsg?.webSearch?.status).toBe("cancelled");

    convState = conversationsReducer(
      convState,
      setAssistantWebSearchResults({
        conversationId: "conv-sse-architecture",
        messageId: "msg-ws-test",
        data: {
          queries: ["q1"],
          sources: [],
          truncated: false,
        },
      }),
    );
    const emptyMsg = convState.items
      .find((c) => c.id === "conv-sse-architecture")
      ?.messages.find((m) => m.id === "msg-ws-test");
    expect(emptyMsg?.webSearch?.status).toBe("empty");

    const serialized = serializeConversationsForStorage([
      {
        id: "c-temp",
        title: "t",
        updatedAt: 1,
        pinned: false,
        isTemporary: false,
        gemId: null,
        messages: [
          {
            id: "m-1",
            role: "assistant",
            content: "",
            createdAt: 1,
            isStreaming: true,
            webSearch: {
              status: "searching",
              queries: ["x"],
              sources: [],
              truncated: false,
            },
          },
        ],
      },
    ]);
    expect(serialized[0]?.messages[0]?.webSearch?.status).toBe("cancelled");
  });

  test("WebSearchCard renders safe clickable http(s) links, empty state, error state, and stopped state", () => {
    expect(safeWebHref("https://example.com/a")).toBe("https://example.com/a");
    expect(safeWebHref("javascript:alert(1)")).toBeUndefined();
    expect(sourceDisplayLabel("https://docs.example.org/guide")).toBe(
      "docs.example.org",
    );

    const successHtml = renderToStaticMarkup(
      createElement(WebSearchCard, {
        webSearch: {
          status: "done",
          mode: "turbo",
          queries: ["bun sse"],
          truncated: true,
          sources: [
            {
              url: "https://bun.sh/docs",
              title: "Bun Docs",
              snippet: "Fast JS runtime",
              publishedAt: "2026-12-01",
            },
            {
              url: "javascript:alert(1)",
              title: "Blocked URL",
            },
          ],
        },
      }),
    );
    expect(successHtml).toContain("Searched the web");
    expect(successHtml).toContain("Turbo");
    expect(successHtml).toContain("bun.sh");
    expect(successHtml).toContain('href="https://bun.sh/docs"');
    expect(successHtml).toContain('target="_blank"');
    expect(successHtml).toContain('rel="noopener noreferrer"');
    expect(successHtml).toContain("Source list truncated");
    expect(successHtml).not.toContain('href="javascript:alert(1)"');
    expect(successHtml).toContain("Blocked URL");

    const emptyHtml = renderToStaticMarkup(
      createElement(WebSearchCard, {
        webSearch: {
          status: "empty",
          queries: ["obscure query"],
          sources: [],
          truncated: false,
        },
      }),
    );
    expect(emptyHtml).toContain("No results found.");

    const errorHtml = renderToStaticMarkup(
      createElement(WebSearchCard, {
        webSearch: {
          status: "error",
          queries: ["failing query"],
          sources: [],
          truncated: false,
          error: "Missing EXA_API_KEY",
        },
      }),
    );
    expect(errorHtml).toContain("Web search failed");
    expect(errorHtml).toContain("Missing EXA_API_KEY");

    const stoppedHtml = renderToStaticMarkup(
      createElement(WebSearchCard, {
        webSearch: {
          status: "cancelled",
          queries: ["stopped query"],
          sources: [],
          truncated: false,
        },
      }),
    );
    expect(stoppedHtml).toContain("Web search stopped");
    expect(stoppedHtml).toContain("Search stopped before results completed.");

    const answerHtml = renderToStaticMarkup(
      createElement(MarkdownContent, {
        content:
          "According to [Bun Docs](https://bun.sh/docs), Bun is fast. Ignore [bad](javascript:alert(1)).",
      }),
    );
    expect(answerHtml).toContain('href="https://bun.sh/docs"');
    expect(answerHtml).toContain('target="_blank"');
    expect(answerHtml).toContain('rel="noopener noreferrer"');
    expect(answerHtml).not.toContain('href="javascript:alert(1)"');
  });

  test("ModelPickerMenu switches from model list to Parallel search modes when web search is enabled", () => {
    const store = makeStore();
    const defaultHtml = renderToStaticMarkup(
      createElement(Provider, {
        store,
        children: createElement(ModelPickerMenu, { menuPlacement: "up" }),
      }),
    );
    expect(defaultHtml).toContain("3 Models");

    store.dispatch(setActiveTool("web-search"));
    expect(store.getState().arenaConfig.singleModelId).toBe(
      OPENROUTER_FREE_MODEL_ID,
    );
    expect(store.getState().arenaConfig.responseMode).toBe("single");

    const fastSearchHtml = renderToStaticMarkup(
      createElement(Provider, {
        store,
        children: createElement(ModelPickerMenu, { menuPlacement: "up" }),
      }),
    );
    expect(fastSearchHtml).toContain("Fast · Free");
    expect(fastSearchHtml).toContain("Choose web search mode, currently Fast");

    store.dispatch(setWebSearchMode("turbo"));
    const turboSearchHtml = renderToStaticMarkup(
      createElement(Provider, {
        store,
        children: createElement(ModelPickerMenu, { menuPlacement: "up" }),
      }),
    );
    expect(turboSearchHtml).toContain("Turbo · Free");
  });
});
