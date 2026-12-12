import { describe, expect, test } from "bun:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Provider } from "react-redux";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  CLOUDFLARE_FLUX_MODEL_ID,
  OPENROUTER_FREE_MODEL_ID,
  PARALLEL_WEB_SEARCH_MODE_OPTIONS,
} from "../lib/arena/constants";
import {
  getPdfVersionFileUrl,
  PDF_VIEWER_DOCUMENT_OPTIONS,
} from "../lib/api";
import { CONNECTOR_MENTIONS, GEMINI_TOOLS } from "../lib/gemini/constants";
import { serializeConversationsForStorage } from "../lib/gemini/workspaceStorage";
import { resolveLiveAssistantStatus } from "../lib/gemini/liveStatus";
import { partitionMcpCatalog } from "../lib/mcp/connectorViews";
import { makeStore } from "../store";
import workspaceUiReducer, {
  clearPendingConnectorProvider,
  openConnectorSetup,
  setSettingsTab,
} from "../store/workspaceUiSlice";
import arenaConfigReducer from "../store/arenaConfigSlice";
import arenaStreamReducer, {
  finishStream,
  setWebSearchResults,
  setWebSearchStatus,
  startStream,
  upsertMcpToolCall,
} from "../store/arenaStreamSlice";
import composerReducer, {
  addAttachments,
  disableConnectorId,
  enableConnectorId,
  setActiveTool,
  setWebSearchMode,
  toggleEnabledConnectorId,
} from "../store/composerSlice";
import conversationsReducer, {
  appendConversationTurn,
  setAssistantWebSearchResults,
  setAssistantWebSearchStatus,
  stopAllStreamingMessages,
  upsertAssistantMcpToolCall,
} from "../store/conversationsSlice";
import { LiveStatusIndicator } from "../components/gemini/chat/liveStatusIndicator";
import { McpToolCard } from "../components/gemini/chat/mcpToolCard";
import {
  WebSearchCard,
  safeWebHref,
  sourceDisplayLabel,
} from "../components/gemini/chat/webSearchCard";
import { MarkdownContent } from "../components/arena/MarkdownContent";
import { computeMentionsPopoverLayout } from "../components/gemini/composer/mentionsPopover";
import { ArenaControlsBody } from "../components/gemini/arena/arenaControlsBody";
import { ArenaMatchupStrip } from "../components/gemini/arena/arenaMatchupStrip";
import { ResponseModeToggle } from "../components/gemini/arena/responseModeToggle";
import { ModelPickerMenu } from "../components/gemini/composer/modelPickerMenu";
import { parseCompareEvent } from "./queries/compare";
import {
  buildImageGenerationPrompt,
  buildPendingAssistantMessage,
  buildPromptWithContext,
  cleanSearchQueryText,
  createPendingWebSearchState,
  resolveActiveConnectorIds,
  resolveSingleModeLock,
  resolveTurnTarget,
} from "./compareStreamHelpers";

function renderWithProviders(
  store: ReturnType<typeof makeStore>,
  node: ReactNode,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  return renderToStaticMarkup(
    createElement(QueryClientProvider, {
      client: queryClient,
      children: createElement(Provider, {
        store,
        children: node,
      }),
    }),
  );
}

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
    const stoppedMsg = convState.messagesById["msg-ws-test"];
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
    const emptyMsg = convState.messagesById["msg-ws-test"];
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
    const defaultHtml = renderWithProviders(
      store,
      createElement(ModelPickerMenu, { menuPlacement: "up" }),
    );
    expect(defaultHtml).toContain("3 Models");

    store.dispatch(setActiveTool("web-search"));
    expect(store.getState().arenaConfig.singleModelId).toBe(
      OPENROUTER_FREE_MODEL_ID,
    );
    expect(store.getState().arenaConfig.responseMode).toBe("single");

    const fastSearchHtml = renderWithProviders(
      store,
      createElement(ModelPickerMenu, { menuPlacement: "up" }),
    );
    expect(fastSearchHtml).toContain("Fast · Free");
    expect(fastSearchHtml).toContain("Choose web search mode, currently Fast");

    store.dispatch(setWebSearchMode("turbo"));
    const turboSearchHtml = renderWithProviders(
      store,
      createElement(ModelPickerMenu, { menuPlacement: "up" }),
    );
    expect(turboSearchHtml).toContain("Turbo · Free");
  });

  test("parses mcp_tool_call events, manages MCP connector state & stop cleanup, and renders McpToolCard", () => {
    const parsedCalling = parseCompareEvent({
      event: "mcp_tool_call",
      data: JSON.stringify({
        modelId: "google/gemini-2.5-flash",
        callId: "call_notion_1",
        connectorId: "mcp_notion",
        connectorName: "Notion Workspace",
        providerId: "notion",
        toolName: "search_pages",
        publicToolName: "mcp__notion__search_pages",
        status: "calling",
        args: { query: "Q4 roadmap" },
      }),
    });
    expect(parsedCalling.event).toBe("mcp_tool_call");
    if (parsedCalling.event === "mcp_tool_call") {
      expect(parsedCalling.data.toolName).toBe("search_pages");
      expect(parsedCalling.data.status).toBe("calling");
    }

    // Composer enabled connector tracking
    let composerState = composerReducer(undefined, enableConnectorId("mcp_1"));
    expect(composerState.enabledConnectorIds).toEqual(["mcp_1"]);
    composerState = composerReducer(composerState, toggleEnabledConnectorId("mcp_2"));
    expect(composerState.enabledConnectorIds).toEqual(["mcp_1", "mcp_2"]);
    composerState = composerReducer(composerState, disableConnectorId("mcp_1"));
    expect(composerState.enabledConnectorIds).toEqual(["mcp_2"]);
    expect(composerState.excludedConnectorIds).toEqual(["mcp_1"]);

    // Auto-includes connected & enabled connectors unless excluded per-chat
    expect(
      resolveActiveConnectorIds(
        [
          {
            id: "mcp_gh",
            providerId: "github",
            name: "GitHub",
            slug: "github",
            transport: "http",
            authMode: "token",
            hasCredentials: true,
            enabled: true,
            status: "connected",
            tools: [],
            toolCount: 46,
            createdAt: "2026-12-11T00:00:00Z",
            updatedAt: "2026-12-11T00:00:00Z",
          },
          {
            id: "mcp_1",
            providerId: "notion",
            name: "Notion",
            slug: "notion",
            transport: "http",
            authMode: "oauth",
            hasCredentials: true,
            enabled: true,
            status: "connected",
            tools: [],
            toolCount: 5,
            createdAt: "2026-12-11T00:00:00Z",
            updatedAt: "2026-12-11T00:00:00Z",
          },
        ],
        composerState.excludedConnectorIds,
        composerState.enabledConnectorIds,
      ),
    ).toEqual(["mcp_gh", "mcp_2"]);

    // ArenaStream + Conversations slices clear loading state on Stop
    let streamState = arenaStreamReducer(
      undefined,
      startStream({
        prompt: "Check Notion",
        models: ["m1"],
        conversationId: "c1",
        messageId: "m_asst",
      }),
    );
    streamState = arenaStreamReducer(
      streamState,
      upsertMcpToolCall({
        modelId: "m1",
        callId: "call_1",
        connectorId: "mcp_1",
        connectorName: "Notion",
        providerId: "notion",
        toolName: "search",
        publicToolName: "mcp__notion__search",
        status: "calling",
      }),
    );
    expect(streamState.mcpToolCalls[0]?.status).toBe("calling");
    streamState = arenaStreamReducer(streamState, finishStream());
    expect(streamState.mcpToolCalls[0]?.status).toBe("error");

    let convState = conversationsReducer(
      undefined,
      appendConversationTurn({
        conversationId: "conv-sse-architecture",
        updatedAt: Date.now(),
        messages: [
          {
            id: "msg-mcp-1",
            role: "assistant",
            content: "",
            createdAt: Date.now(),
            isStreaming: true,
          },
        ],
      }),
    );
    convState = conversationsReducer(
      convState,
      upsertAssistantMcpToolCall({
        conversationId: "conv-sse-architecture",
        messageId: "msg-mcp-1",
        event: {
          callId: "call_db_1",
          connectorId: "mcp_db",
          connectorName: "MongoDB Atlas",
          providerId: "database",
          toolName: "find",
          publicToolName: "mcp__database__find",
          status: "calling",
        },
      }),
    );
    expect(convState.messagesById["msg-mcp-1"]?.mcpToolCalls?.[0]?.status).toBe(
      "calling",
    );
    convState = conversationsReducer(convState, stopAllStreamingMessages());
    expect(convState.messagesById["msg-mcp-1"]?.mcpToolCalls?.[0]?.status).toBe(
      "error",
    );

    const cardHtml = renderToStaticMarkup(
      createElement(McpToolCard, {
        calls: [
          {
            callId: "call_done",
            connectorId: "mcp_slack",
            connectorName: "Slack Official",
            providerId: "slack",
            toolName: "search_messages",
            publicToolName: "mcp__slack__search_messages",
            status: "done",
            args: { channel: "#engineering" },
            resultPreview: '{"messages":3}',
            durationMs: 42,
          },
        ],
      }),
    );
    expect(cardHtml).toContain("Used 1 MCP tool");
    expect(cardHtml).toContain("Slack Official");
    expect(cardHtml).toContain("search_messages");
    expect(cardHtml).toContain("42ms");

    // Enabling a connector forces single-model mode even when arena mode is selected
    const connectorTarget = resolveTurnTarget({
      isImageTurn: false,
      isWebSearchTurn: false,
      hasActiveConnectors: true,
      responseMode: "arena",
      singleModelId: "openrouter/free",
      arenaModels: ["model-a", "model-b", "model-c"],
    });
    expect(connectorTarget.isArenaTurn).toBe(false);
    expect(connectorTarget.modelsToRun).toEqual(["openrouter/free"]);
    expect(connectorTarget.singleModelId).toBe("openrouter/free");

    const configAfterConnector = arenaConfigReducer(
      undefined,
      enableConnectorId("mcp_gh"),
    );
    expect(configAfterConnector.responseMode).toBe("single");

    const connectorStore = makeStore();
    connectorStore.dispatch(enableConnectorId("mcp_gh"));
    const connectorModelPickerHtml = renderWithProviders(
      connectorStore,
      createElement(ModelPickerMenu, {
        menuPlacement: "up",
        connectorsActive: true,
      }),
    );
    expect(connectorModelPickerHtml).toContain("Gemini 2.5 Flash Lite");
    expect(connectorModelPickerHtml).not.toContain("3 Models");

    // Catalog partitioning keeps unconnected MCP providers cleanly separated
    const partitioned = partitionMcpCatalog(
      [
        {
          providerId: "github",
          name: "GitHub (Official)",
          description: "Repos",
          category: "engineering",
          defaultTransport: "http",
          supportedAuthModes: ["oauth", "token"],
          presets: [],
        },
        {
          providerId: "notion",
          name: "Notion",
          description: "Docs",
          category: "productivity",
          defaultTransport: "http",
          supportedAuthModes: ["oauth"],
          presets: [],
        },
        {
          providerId: "linear",
          name: "Linear",
          description: "Issues",
          category: "engineering",
          defaultTransport: "http",
          supportedAuthModes: ["oauth"],
          presets: [],
        },
      ],
      [
        {
          id: "mcp_gh",
          providerId: "github",
          name: "GitHub",
          slug: "github",
          transport: "http",
          authMode: "token",
          hasCredentials: true,
          enabled: true,
          status: "connected",
          tools: [],
          toolCount: 46,
          createdAt: "2026-12-11T00:00:00Z",
          updatedAt: "2026-12-11T00:00:00Z",
        },
      ],
    );
    expect(partitioned.unconnectedCatalog.map((i) => i.providerId)).toEqual([
      "notion",
      "linear",
    ]);
    expect(partitioned.connectedCatalog.map((i) => i.providerId)).toEqual([
      "github",
    ]);
    expect(partitioned.connectedCountByProvider.get("github")).toBe(1);

    // Deep-link connector setup opens Settings -> apps with provider pre-selected
    let uiState = workspaceUiReducer(undefined, openConnectorSetup("notion"));
    expect(uiState.settingsTab).toBe("apps");
    expect(uiState.pendingConnectorProviderId).toBe("notion");
    uiState = workspaceUiReducer(uiState, clearPendingConnectorProvider());
    expect(uiState.pendingConnectorProviderId).toBeNull();
    uiState = workspaceUiReducer(uiState, openConnectorSetup("linear"));
    uiState = workspaceUiReducer(uiState, setSettingsTab(null));
    expect(uiState.pendingConnectorProviderId).toBeNull();

    // Enabling any connector disables active web-search mode
    let wsComposer = composerReducer(undefined, setActiveTool("web-search"));
    expect(wsComposer.activeTool).toBe("web-search");
    wsComposer = composerReducer(wsComposer, enableConnectorId("mcp_gh"));
    expect(wsComposer.activeTool).toBeNull();
    expect(wsComposer.enabledConnectorIds).toEqual(["mcp_gh"]);

    wsComposer = composerReducer(wsComposer, setActiveTool("web-search"));
    wsComposer = composerReducer(wsComposer, toggleEnabledConnectorId("mcp_db"));
    expect(wsComposer.activeTool).toBeNull();

    // MentionsPopover positions dynamically by screen height and aligns flush with composer
    const welcomeLayout = computeMentionsPopoverLayout({
      anchorRect: { left: 280, top: 240, bottom: 304, width: 720 },
      viewportWidth: 1280,
      viewportHeight: 720,
      itemCount: 8,
      preferredPlacement: "up",
    });
    expect(welcomeLayout.placement).toBe("down");
    expect(welcomeLayout.left).toBe(280);
    expect(welcomeLayout.width).toBe(720);
    expect(welcomeLayout.top).toBe(312);

    const dockedChatLayout = computeMentionsPopoverLayout({
      anchorRect: { left: 280, top: 600, bottom: 684, width: 720 },
      viewportWidth: 1280,
      viewportHeight: 720,
      itemCount: 8,
      preferredPlacement: "up",
    });
    expect(dockedChatLayout.placement).toBe("up");
    expect(dockedChatLayout.bottom).toBe(128);

    const compactViewportLayout = computeMentionsPopoverLayout({
      anchorRect: { left: 16, top: 380, bottom: 440, width: 358 },
      viewportWidth: 390,
      viewportHeight: 460,
      itemCount: 10,
      preferredPlacement: "up",
    });
    expect(compactViewportLayout.placement).toBe("up");
    expect(compactViewportLayout.maxListHeight).toBeLessThanOrEqual(336);
    expect(compactViewportLayout.isOverflowing).toBe(true);
  });

  test("resolveLiveAssistantStatus transitions Thinking -> Searching -> Reading sources and renders LiveStatusIndicator", () => {
    expect(
      resolveLiveAssistantStatus({ isStreaming: false, hasContent: false }),
    ).toBeNull();
    expect(
      resolveLiveAssistantStatus({ isStreaming: true, hasContent: true }),
    ).toBeNull();
    expect(
      resolveLiveAssistantStatus({
        isStreaming: true,
        hasContent: false,
        isImageMessage: true,
      }),
    ).toBeNull();

    // Plain streaming turn
    expect(
      resolveLiveAssistantStatus({ isStreaming: true, hasContent: false }),
    ).toEqual({
      key: "thinking",
      phase: "thinking",
      label: "Thinking...",
    });

    // Web search: preparing -> searching -> reading sources -> empty -> cancelled
    expect(
      resolveLiveAssistantStatus({
        isStreaming: true,
        hasContent: false,
        webSearch: {
          status: "preparing",
          queries: [],
          sources: [],
          truncated: false,
        },
      }),
    ).toEqual({
      key: "thinking",
      phase: "thinking",
      label: "Thinking...",
    });

    const searching = resolveLiveAssistantStatus({
      isStreaming: true,
      hasContent: false,
      webSearch: {
        status: "searching",
        queries: ["latest badminton news", "bwf finals 2026"],
        sources: [],
        truncated: false,
      },
    });
    expect(searching).toEqual({
      key: "searching:latest badminton news",
      phase: "searching",
      label: "Searching...",
      detail: 'for "latest badminton news" (+1 more)',
    });

    const reading = resolveLiveAssistantStatus({
      isStreaming: true,
      hasContent: false,
      webSearch: {
        status: "done",
        queries: ["latest badminton news"],
        sources: [
          { url: "https://www.reuters.com/sports/1", title: "Reuters" },
          { url: "https://bbc.com/sport/2", title: "BBC" },
        ],
        truncated: false,
      },
    });
    expect(reading).toEqual({
      key: "reading:2",
      phase: "reading",
      label: "Reading 2 sources...",
      detail: "reuters.com, bbc.com",
    });

    expect(
      resolveLiveAssistantStatus({
        isStreaming: true,
        hasContent: false,
        webSearch: {
          status: "cancelled",
          queries: [],
          sources: [],
          truncated: false,
        },
      }),
    ).toBeNull();

    // MCP tool call turn
    const toolStatus = resolveLiveAssistantStatus({
      isStreaming: true,
      hasContent: false,
      mcpToolCalls: [
        {
          callId: "call_1",
          connectorId: "mcp_gh",
          connectorName: "GitHub",
          providerId: "github",
          toolName: "search_repositories",
          publicToolName: "search_repositories",
          status: "calling",
        },
      ],
    });
    expect(toolStatus).toEqual({
      key: "tool:call_1",
      phase: "tool",
      label: "Using GitHub...",
      detail: "search_repositories",
    });

    // LiveStatusIndicator renders accessible status with shimmer and inline progress detail
    const html = renderToStaticMarkup(
      createElement(LiveStatusIndicator, { status: searching! }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('data-live-status="searching"');
    expect(html).toContain("Searching...");
    expect(html).toContain("satyaki-shimmer");
    expect(html).toContain("latest badminton news");
  });

  test("CONNECTOR_MENTIONS suggests @PDF to read, create, and verify PDFs and locks PDF turns to single-model mode", () => {
    const pdfMention = CONNECTOR_MENTIONS.find((m) => m.toolId === "pdf");
    expect(pdfMention).toBeDefined();
    expect(pdfMention?.label).toBe("PDF");
    expect(pdfMention?.token).toBe("@PDF");
    expect(pdfMention?.category).toBe("Connector");
    expect(pdfMention?.description).toBe("Read, create, and verify PDFs");

    const pdfTool = GEMINI_TOOLS.find((t) => t.id === "pdf");
    expect(pdfTool?.label).toBe("PDF");
    expect(pdfTool?.description).toBe("Read, create, and verify PDFs");

    const target = resolveTurnTarget({
      isImageTurn: false,
      isPdfTurn: true,
      responseMode: "arena",
      singleModelId: "openrouter/free",
      arenaModels: ["m1", "m2", "m3"],
    });
    expect(target.isArenaTurn).toBe(false);
    expect(target.modelsToRun).toEqual(["openrouter/free"]);

    // react-pdf <Document> options constant is frozen and referentially stable,
    // while version URLs are primitive strings to avoid object-identity reload warnings.
    expect(Object.isFrozen(PDF_VIEWER_DOCUMENT_OPTIONS)).toBe(true);
    expect(PDF_VIEWER_DOCUMENT_OPTIONS.withCredentials).toBe(true);
    expect(typeof getPdfVersionFileUrl("art_1", 2, { chatId: "c1" })).toBe(
      "string",
    );
  });

  test("tools, PDFs, and connectors enforce single-model mode and hide 3-model UI controls", () => {
    expect(resolveSingleModeLock({})).toEqual({
      isLockedSingle: false,
      lockReason: null,
    });
    expect(resolveSingleModeLock({ activeTool: "canvas" })).toEqual({
      isLockedSingle: true,
      lockReason: "Single model mode is active while a tool is selected.",
    });
    expect(resolveSingleModeLock({ hasPdfAttachment: true })).toEqual({
      isLockedSingle: true,
      lockReason: "Single model mode is active while working with PDFs.",
    });
    expect(resolveSingleModeLock({ hasActiveConnectors: true })).toEqual({
      isLockedSingle: true,
      lockReason: "Single model mode is active while MCP connectors are enabled.",
    });

    // Backend routing target obeys hasActiveTool even if responseMode is arena
    const canvasTarget = resolveTurnTarget({
      isImageTurn: false,
      hasActiveTool: true,
      responseMode: "arena",
      singleModelId: "google/gemini-2.5-flash-lite",
      arenaModels: ["m1", "m2", "m3"],
    });
    expect(canvasTarget.isArenaTurn).toBe(false);
    expect(canvasTarget.modelsToRun).toEqual(["google/gemini-2.5-flash-lite"]);

    // Redux extraReducers switch responseMode to single on tool or PDF attachment
    const afterCanvas = arenaConfigReducer(undefined, setActiveTool("canvas"));
    expect(afterCanvas.responseMode).toBe("single");

    const afterPdf = arenaConfigReducer(
      undefined,
      addAttachments([
        {
          id: "att-pdf-1",
          name: "brief.pdf",
          size: 1024,
          mimeType: "application/pdf",
        },
      ]),
    );
    expect(afterPdf.responseMode).toBe("single");

    // Unlocked default state exposes 3 Models
    const unlockedStore = makeStore();
    const unlockedToggleHtml = renderWithProviders(
      unlockedStore,
      createElement(ResponseModeToggle, { variant: "segmented" }),
    );
    expect(unlockedToggleHtml).toContain("Single");
    expect(unlockedToggleHtml).toContain("3 Models");

    // Activating any tool hides 3 Models in ResponseModeToggle, ModelPickerMenu, ArenaMatchupStrip, and ArenaControlsBody
    const toolStore = makeStore();
    toolStore.dispatch(setActiveTool("canvas"));

    const lockedToggleHtml = renderWithProviders(
      toolStore,
      createElement(ResponseModeToggle, { variant: "segmented" }),
    );
    expect(lockedToggleHtml).toContain("Single");
    expect(lockedToggleHtml).not.toContain("3 Models");

    const lockedPickerHtml = renderWithProviders(
      toolStore,
      createElement(ModelPickerMenu, { menuPlacement: "up" }),
    );
    expect(lockedPickerHtml).toContain("Gemini 2.5 Flash Lite");
    expect(lockedPickerHtml).not.toContain("3 Models");

    const lockedStripHtml = renderWithProviders(
      toolStore,
      createElement(ArenaMatchupStrip),
    );
    expect(lockedStripHtml).toContain("Gemini 2.5 Flash Lite");
    expect(lockedStripHtml).not.toContain("Judge:");

    const lockedBodyHtml = renderWithProviders(
      toolStore,
      createElement(ArenaControlsBody, {
        isImageMode: false,
        isSingle: true,
        isLockedSingle: true,
        lockReason: "Single model mode is active while a tool is enabled",
        isStreaming: false,
        singleModelId: "google/gemini-2.5-flash-lite",
        selectedModels: ["m1", "m2", "m3"],
        judgeModel: "j1",
        blindMode: false,
      }),
    );
    expect(lockedBodyHtml).toContain("Locked");
    expect(lockedBodyHtml).toContain(
      "Single model mode is active while a tool is enabled",
    );
    expect(lockedBodyHtml).not.toContain("3 Models");
  });
});
