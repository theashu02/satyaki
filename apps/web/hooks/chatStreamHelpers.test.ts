import { describe, expect, test } from "bun:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Provider } from "react-redux";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  CLOUDFLARE_FLUX_MODEL_ID,
  CONNECTOR_MENTIONS,
  FIRECRAWL_RESEARCH_PROVIDER,
  GEMINI_TOOLS,
  OPENROUTER_FREE_MODEL_ID,
  PARALLEL_WEB_SEARCH_MODE_OPTIONS,
  cleanResearchPaperQuery,
  hasResearchPaperMention,
  hasSendablePromptText,
  stripResearchPaperMentions,
  serializeConversationsForStorage,
} from "../common";
import { getDocumentPdfFileUrl, PDF_VIEWER_DOCUMENT_OPTIONS } from "../lib/api";
import { resolveLiveAssistantStatus } from "../lib/gemini/liveStatus";
import {
  appendConversationTurn,
  chatStreamReducer,
  clearPendingConnectorProvider,
  composerReducer,
  conversationsReducer,
  disableConnectorId,
  enableConnectorId,
  finishStream,
  makeStore,
  openCanvasArtifact,
  openConnectorSetup,
  openPdfDocument,
  openSourcesForMessage,
  prependConversation,
  resetForNewChat,
  selectActiveSourcesMessageId,
  setActiveConversationId,
  setActiveTool,
  setAssistantWebSearchResults,
  setAssistantWebSearchStatus,
  setChatModelId,
  setSettingsTab,
  setSourcesPanelCollapsed,
  setWebSearchMode,
  setWebSearchResults,
  setWebSearchStatus,
  startStream,
  stopAllStreamingMessages,
  toggleEnabledConnectorId,
  upsertAssistantMcpToolCall,
  upsertMcpToolCall,
  workspaceUiReducer,
} from "../store";
import { sourceFaviconUrl } from "../common";
import { LiveStatusIndicator } from "../components/gemini/chat/liveStatusIndicator";
import { MarkdownContent } from "../components/gemini/chat/markdownContent";
import { McpToolCard } from "../components/gemini/chat/mcpToolCard";
import {
  WebSearchCard,
  safeWebHref,
  sourceDisplayLabel,
} from "../components/gemini/chat/webSearchCard";
import {
  WebSearchRightPanel,
  WebSearchSourcesTriggerChip,
} from "../components/gemini/chat/webSearchSourcesPanel";
import {
  ComposerChipsBar,
  ComposerToolChip,
  ModelPickerMenu,
  computeMentionsPopoverLayout,
  renderGeminiToolIcon,
  resolveToolChipSpec,
} from "../components/gemini/composer";
import {
  applyMentionInsertion,
  detectManualMentionTool,
  filterComposerMentions,
} from "../components/gemini/composer/composerMentionUtils";
import { parseChatEvent } from "./queries";
import {
  buildImageGenerationPrompt,
  buildPendingAssistantMessage,
  buildPromptWithContext,
  cleanSearchQueryText,
  createPendingWebSearchState,
  resolveActiveConnectorIds,
  resolveTurnModelId,
  sanitizeToolId,
} from ".";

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

describe("chatStreamHelpers", () => {
  test("resolveTurnModelId selects FLUX for images, openrouter/free for web search, and configured chat model otherwise", () => {
    expect(
      resolveTurnModelId({
        isImageTurn: true,
        chatModelId: "model-a",
      }),
    ).toBe(CLOUDFLARE_FLUX_MODEL_ID);

    expect(
      resolveTurnModelId({
        isImageTurn: false,
        isWebSearchTurn: true,
        chatModelId: "model-a",
      }),
    ).toBe(OPENROUTER_FREE_MODEL_ID);

    expect(
      resolveTurnModelId({
        isImageTurn: false,
        chatModelId: "openai/gpt-4o-mini",
      }),
    ).toBe("openai/gpt-4o-mini");

    const configOnWebSearch = composerReducer(
      undefined,
      setActiveTool("web-search"),
    );
    expect(configOnWebSearch.activeTool).toBe("web-search");
    expect(configOnWebSearch.chatModelId).toBe(OPENROUTER_FREE_MODEL_ID);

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
      singleModelId: CLOUDFLARE_FLUX_MODEL_ID,
      aspectRatio: "16:9",
      parentImageId: "img-prev",
    });

    expect(imageMsg.isStreaming).toBe(true);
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
      singleModelId: "google/gemini-2.5-flash-lite",
    });

    expect(chatMsg.generatedImage).toBeUndefined();
    expect(chatMsg.singleModelId).toBe("google/gemini-2.5-flash-lite");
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
      singleModelId: OPENROUTER_FREE_MODEL_ID,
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
      singleModelId: "openai/gpt-4o-mini",
    });
    expect(withoutSearch.webSearch).toBeUndefined();
  });

  test("parseChatEvent parses search_status and search_results SSE payloads", () => {
    const statusEvt = parseChatEvent({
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

    const resultsEvt = parseChatEvent({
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

    const edenDateConvertedEvt = parseChatEvent({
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

    expect(() =>
      parseChatEvent({
        event: "judge_result",
        data: JSON.stringify({ winnerModel: "m1" }),
      }),
    ).toThrow();
  });

  test("Redux slices update webSearch state and clear loading status on cancellation", () => {
    let streamState = chatStreamReducer(
      undefined,
      startStream({
        prompt: "search query",
        modelId: "openai/gpt-4o-mini",
        conversationId: "conv-1",
        messageId: "msg-a1",
        webSearch: createPendingWebSearchState(),
      }),
    );
    expect(streamState.webSearch?.status).toBe("preparing");

    streamState = chatStreamReducer(
      streamState,
      setWebSearchStatus({ status: "searching", queries: ["search query"] }),
    );
    expect(streamState.webSearch?.status).toBe("searching");

    const cancelledStream = chatStreamReducer(streamState, finishStream());
    expect(cancelledStream.isStreaming).toBe(false);
    expect(cancelledStream.webSearch?.status).toBe("cancelled");

    const settledStream = chatStreamReducer(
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
    convState = conversationsReducer(convState, stopAllStreamingMessages());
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

  test("WebSearchCard and MarkdownContent render safe clickable http(s) links, empty, error, and stopped states", () => {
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
    expect(successHtml).toContain("Sources");
    expect(successHtml).toContain('aria-expanded="true"');
    expect(successHtml).toContain('data-slot="collapsible-trigger"');
    expect(successHtml).toContain("rounded-full");
    expect(successHtml).toContain("Searched the web");
    expect(successHtml).toContain('data-slot="card"');
    expect(successHtml).toContain("gemini-scrollbar");
    expect(successHtml).toContain("Turbo");
    expect(successHtml).toContain("bun.sh");
    expect(successHtml).toContain('href="https://bun.sh/docs"');
    expect(successHtml).toContain('target="_blank"');
    expect(successHtml).toContain('rel="noopener noreferrer"');
    expect(successHtml).toContain("Source list truncated");
    expect(successHtml).not.toContain('href="javascript:alert(1)"');
    expect(successHtml).toContain("Blocked URL");

    // Collapsed pill shows stacked favicons + count and unmounts the heavy list DOM
    const collapsedPillHtml = renderToStaticMarkup(
      createElement(WebSearchCard, {
        defaultExpanded: false,
        webSearch: {
          status: "done",
          queries: ["bun sse"],
          truncated: false,
          sources: [
            {
              url: "https://bun.sh/docs",
              title: "Bun Docs",
              snippet: "Fast JS runtime",
            },
            {
              url: "https://nodejs.org/en",
              title: "Node.js",
              snippet: "JS runtime",
            },
          ],
        },
      }),
    );
    expect(collapsedPillHtml).toContain("Sources");
    expect(collapsedPillHtml).toContain('aria-expanded="false"');
    expect(collapsedPillHtml).toContain('data-slot="avatar"');
    expect(collapsedPillHtml).toContain(">2<");
    expect(collapsedPillHtml).not.toContain("Fast JS runtime");

    const sheetHtml = renderToStaticMarkup(
      createElement(WebSearchCard, {
        variant: "sheet",
        onClose: () => {},
        webSearch: {
          status: "done",
          queries: ["bun sse"],
          truncated: false,
          sources: [
            {
              url: "https://bun.sh/docs",
              title: "Bun Docs",
              snippet: "Fast JS runtime",
            },
          ],
        },
      }),
    );
    expect(sheetHtml).toContain('aria-label="Close sources"');
    expect(sheetHtml).toContain("h-14");
    expect(sheetHtml).toContain("Bun Docs");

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
          error: "Missing PARALLEL_API_KEY",
        },
      }),
    );
    expect(errorHtml).toContain("Web search failed");

    const markdownHtml = renderToStaticMarkup(
      createElement(MarkdownContent, {
        content:
          "Read [Bun Docs](https://bun.sh/docs) and [Ignore](javascript:alert(1))",
      }),
    );
    expect(markdownHtml).toContain('href="https://bun.sh/docs"');
    expect(markdownHtml).not.toContain("javascript:alert(1)");

    const scrapeCardHtml = renderToStaticMarkup(
      createElement(WebSearchCard, {
        webSearch: {
          status: "done",
          provider: "firecrawl",
          queries: ["https://firecrawl.dev/"],
          truncated: false,
          sources: [
            {
              url: "https://firecrawl.dev/",
              title: "Firecrawl",
              snippet: "Turn websites into LLM-ready data.",
            },
          ],
        },
      }),
    );
    expect(scrapeCardHtml).toContain("Scraped website");
    expect(scrapeCardHtml).toContain("1 page");
    expect(scrapeCardHtml).toContain("firecrawl.dev");

    expect(
      resolveLiveAssistantStatus({
        isStreaming: true,
        hasContent: false,
        webSearch: {
          status: "searching",
          provider: "firecrawl",
          queries: ["https://firecrawl.dev/"],
          sources: [],
          truncated: false,
        },
      }),
    ).toEqual({
      key: "scraping:firecrawl.dev",
      phase: "searching",
      label: "Scraping website...",
      detail: "firecrawl.dev",
    });
  });

  test("ModelPickerMenu switches between single model selection and Parallel search modes with no 3-model option", () => {
    const store = makeStore();
    const defaultHtml = renderWithProviders(
      store,
      createElement(ModelPickerMenu, { menuPlacement: "up" }),
    );
    expect(defaultHtml).toContain("Gemini 2.5 Flash Lite");
    expect(defaultHtml).not.toContain("3 Models");

    store.dispatch(setChatModelId("openai/gpt-4o-mini"));
    const customModelHtml = renderWithProviders(
      store,
      createElement(ModelPickerMenu, { menuPlacement: "up" }),
    );
    expect(customModelHtml).toContain("GPT-4o Mini");

    store.dispatch(setActiveTool("web-search"));
    expect(store.getState().composer.chatModelId).toBe(
      OPENROUTER_FREE_MODEL_ID,
    );

    const fastSearchHtml = renderWithProviders(
      store,
      createElement(ModelPickerMenu, { menuPlacement: "up" }),
    );
    expect(fastSearchHtml).toContain("Fast");
    expect(fastSearchHtml).toContain("Choose web search mode, currently Fast");

    store.dispatch(setWebSearchMode("turbo"));
    const turboSearchHtml = renderWithProviders(
      store,
      createElement(ModelPickerMenu, { menuPlacement: "up" }),
    );
    expect(turboSearchHtml).toContain("Turbo");
  });

  test("ComposerToolChip renders reusable removable tool chips and dropdown trigger chips", () => {
    const removableHtml = renderToStaticMarkup(
      createElement(ComposerToolChip, {
        label: "Developer",
        leadingIcon: createElement("span", { "data-testid": "dev-icon" }),
        removable: true,
        "aria-label": "Remove Developer tool",
      }),
    );
    expect(removableHtml).toContain("Developer");
    expect(removableHtml).toContain('data-testid="dev-icon"');
    expect(removableHtml).toContain('aria-label="Remove Developer tool"');
    expect(removableHtml).toContain("sm:group-hover/chip:inline-flex");
    expect(removableHtml).toContain("size-3.5");
    expect(removableHtml).not.toContain("bg-gemini-text");

    const triggerHtml = renderToStaticMarkup(
      createElement(ComposerToolChip, {
        label: "Research",
        size: "sm",
        trailingIcon: createElement("span", { "data-testid": "chevron-icon" }),
      }),
    );
    expect(triggerHtml).toContain("Research");
    expect(triggerHtml).toContain('data-testid="chevron-icon"');
    expect(triggerHtml).toContain("h-7");
    expect(triggerHtml).not.toContain("sm:group-hover/chip:inline-flex");

    const chipsBarHtml = renderToStaticMarkup(
      createElement(ComposerChipsBar, {
        activeGem: {
          id: "gem_1",
          name: "Coach",
          description: "Helps with interviews",
          instruction: "Be concise.",
          accentColor: "#0b57d0",
          icon: "sparkles",
          isCustom: false,
        },
        isImageMode: false,
        activeConnectors: [],
        showEditTargetChip: false,
        activeEditTargetImage: null,
        activeConversationId: null,
        attachments: [],
        onClearGem: () => {},
        onDisableConnector: () => {},
        onUnlinkEditImage: () => {},
        onRemoveAttachment: () => {},
      }),
    );
    expect(chipsBarHtml).toContain("Gem: Coach");
    expect(chipsBarHtml).not.toContain("Remove Developer Search");

    const devChipHtml = renderToStaticMarkup(
      createElement(ComposerToolChip, {
        label: "Developer Search",
        leadingIcon: createElement("span", { "data-testid": "dev-chip-icon" }),
        removable: true,
        "aria-label": "Remove Developer Search",
      }),
    );
    expect(devChipHtml).toContain("Developer Search");
    expect(devChipHtml).toContain("h-9");
    expect(devChipHtml).toContain("sm:group-hover/chip:inline-flex");

    const webIconHtml = renderToStaticMarkup(
      createElement("span", null, renderGeminiToolIcon("web-search")),
    );
    expect(webIconHtml).toContain("lucide-globe");

    const imageTool = GEMINI_TOOLS.find(
      (tool) => tool.id === "create-images",
    )!;
    const developerTool = GEMINI_TOOLS.find(
      (tool) => tool.id === "developer-search",
    )!;
    const webSearchTool = GEMINI_TOOLS.find(
      (tool) => tool.id === "web-search",
    )!;

    expect(resolveToolChipSpec(null, false)).toBeNull();

    expect(resolveToolChipSpec(imageTool, true)).toMatchObject({
      id: "create-images",
      label: "Images",
      ariaLabel: "Exit create images",
      disabled: false,
      showImageControls: true,
    });

    expect(resolveToolChipSpec(webSearchTool, true)).toMatchObject({
      id: "web-search",
      label: "Search",
      tooltip: "Web search enabled",
      ariaLabel: "Disable web search",
      disabled: true,
    });

    expect(resolveToolChipSpec(developerTool, false)).toMatchObject({
      id: "developer-search",
      label: "Developer Search",
      ariaLabel: "Remove Developer Search",
      tooltip: "Developer Search enabled (click to exit)",
      disabled: false,
    });
  });

  test("parses mcp_tool_call events, manages MCP connector state & stop cleanup, and renders McpToolCard", () => {
    const parsedCalling = parseChatEvent({
      event: "mcp_tool_call",
      data: JSON.stringify({
        modelId: "google/gemini-2.5-flash-lite",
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

    let composerState = composerReducer(undefined, enableConnectorId("mcp_1"));
    expect(composerState.enabledConnectorIds).toEqual(["mcp_1"]);
    composerState = composerReducer(
      composerState,
      toggleEnabledConnectorId("mcp_2"),
    );
    expect(composerState.enabledConnectorIds).toEqual(["mcp_1", "mcp_2"]);
    composerState = composerReducer(composerState, disableConnectorId("mcp_1"));
    expect(composerState.enabledConnectorIds).toEqual(["mcp_2"]);
    expect(composerState.excludedConnectorIds).toEqual(["mcp_1"]);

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

    let streamState = chatStreamReducer(
      undefined,
      startStream({
        prompt: "Check Notion",
        modelId: "m1",
        conversationId: "c1",
        messageId: "m_asst",
      }),
    );
    streamState = chatStreamReducer(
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
    streamState = chatStreamReducer(streamState, finishStream());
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
          callId: "call_db",
          connectorId: "mcp_db",
          connectorName: "MongoDB",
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

    let uiState = workspaceUiReducer(undefined, openConnectorSetup("notion"));
    expect(uiState.settingsTab).toBe("apps");
    expect(uiState.pendingConnectorProviderId).toBe("notion");
    uiState = workspaceUiReducer(uiState, clearPendingConnectorProvider());
    expect(uiState.pendingConnectorProviderId).toBeNull();
    uiState = workspaceUiReducer(uiState, openConnectorSetup("linear"));
    uiState = workspaceUiReducer(uiState, setSettingsTab(null));
    expect(uiState.pendingConnectorProviderId).toBeNull();

    let wsComposer = composerReducer(undefined, setActiveTool("web-search"));
    expect(wsComposer.activeTool).toBe("web-search");
    wsComposer = composerReducer(wsComposer, enableConnectorId("mcp_gh"));
    expect(wsComposer.activeTool).toBeNull();
    expect(wsComposer.enabledConnectorIds).toEqual(["mcp_gh"]);

    wsComposer = composerReducer(wsComposer, setActiveTool("web-search"));
    wsComposer = composerReducer(
      wsComposer,
      toggleEnabledConnectorId("mcp_db"),
    );
    expect(wsComposer.activeTool).toBeNull();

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

    expect(
      resolveLiveAssistantStatus({ isStreaming: true, hasContent: false }),
    ).toEqual({
      key: "thinking",
      phase: "thinking",
      label: "Thinking...",
    });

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
          { url: "https://reuters.com/sports/bwf", title: "Reuters" },
          { url: "https://bbc.com/sport/badminton", title: "BBC" },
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

  test("PDF agent tool and @PDF mention are unavailable while PDF viewer URL helpers remain intact", () => {
    expect(CONNECTOR_MENTIONS.some((m) => m.token === "@PDF")).toBe(false);
    expect(GEMINI_TOOLS.some((t) => t.id === ("pdf" as string))).toBe(false);
    expect(sanitizeToolId("pdf")).toBeNull();
    expect(
      buildPromptWithContext({
        userContent: "Summarize my notes",
        activeGem: null,
        customInstructions: "",
        toolUsed: "pdf" as never,
      }),
    ).toBe("Summarize my notes");

    expect(Object.isFrozen(PDF_VIEWER_DOCUMENT_OPTIONS)).toBe(true);
    expect(PDF_VIEWER_DOCUMENT_OPTIONS.withCredentials).toBe(true);
    expect(typeof getDocumentPdfFileUrl("doc_1", 2, { chatId: "c1" })).toBe(
      "string",
    );
  });

  test("right-side Sources panel tracks latest/selected search results, stays responsive, and cleans up on navigation", () => {
    expect(sourceFaviconUrl("https://bun.sh/docs")).toBe(
      "https://www.google.com/s2/favicons?domain=bun.sh&sz=32",
    );
    expect(sourceFaviconUrl("http://localhost:3000")).toBeUndefined();
    expect(sourceFaviconUrl("http://127.0.0.1/test")).toBeUndefined();
    expect(sourceFaviconUrl("javascript:alert(1)")).toBeUndefined();

    const store = makeStore();
    store.dispatch(
      prependConversation({
        id: "conv_sources",
        title: "Gaza & Firecrawl",
        updatedAt: 201,
        pinned: false,
        isTemporary: false,
        gemId: null,
        messages: [
          {
            id: "u_1",
            role: "user",
            content: "search Gaza news",
            createdAt: 100,
          },
          {
            id: "a_1",
            role: "assistant",
            content: "First summary",
            createdAt: 101,
            webSearch: {
              status: "done",
              queries: ["Gaza news"],
              truncated: false,
              sources: [
                {
                  url: "https://aljazeera.com/news",
                  title: "Al Jazeera Coverage",
                  snippet: "Latest updates",
                },
              ],
            },
          },
          {
            id: "u_2",
            role: "user",
            content: "check https://firecrawl.dev",
            createdAt: 200,
          },
          {
            id: "a_2",
            role: "assistant",
            content: "",
            createdAt: 201,
            isStreaming: true,
          },
        ],
      }),
    );
    store.dispatch(setActiveConversationId("conv_sources"));

    // Selecting the conversation automatically points to latest displayable sources (a_1)
    // while a_2 is still preparing with zero sources.
    store.dispatch(
      startStream({
        prompt: "check https://firecrawl.dev",
        modelId: "openrouter/free",
        conversationId: "conv_sources",
        messageId: "a_2",
        webSearch: createPendingWebSearchState(),
      }),
    );
    expect(selectActiveSourcesMessageId(store.getState())).toBe("a_1");

    // Simulate user having collapsed an earlier Sources panel; incoming data must auto-open it.
    store.dispatch(setSourcesPanelCollapsed(true));
    expect(store.getState().workspaceUi.isSourcesPanelCollapsed).toBe(true);

    // Once live streaming receives sources for a_2, right panel switches and expands automatically.
    store.dispatch(
      setWebSearchResults({
        queries: ["https://firecrawl.dev"],
        provider: "firecrawl",
        truncated: false,
        sources: [
          {
            url: "https://firecrawl.dev",
            title: "Firecrawl Docs",
            snippet: "Web scraping API",
          },
        ],
      }),
    );
    expect(selectActiveSourcesMessageId(store.getState())).toBe("a_2");
    expect(store.getState().workspaceUi.isSourcesPanelCollapsed).toBe(false);

    const panelHtml = renderWithProviders(
      store,
      createElement(WebSearchRightPanel),
    );
    expect(panelHtml).toContain('aria-label="Sources panel"');
    expect(panelHtml).toContain("animate-gemini-panel-in");
    expect(panelHtml).toContain('data-slot="collapsible-content"');
    expect(panelHtml).toContain("Sources");
    expect(panelHtml).toContain("Firecrawl Docs");

    const focusedChipHtml = renderWithProviders(
      store,
      createElement(WebSearchSourcesTriggerChip, {
        messageId: "a_2",
        webSearch: store.getState().chatStream.webSearch!,
      }),
    );
    expect(focusedChipHtml).toContain("lg:hidden");

    // Selecting an older turn on desktop switches the right panel without popping mobile Sheet.
    store.dispatch(
      openSourcesForMessage({ messageId: "a_1", openSheet: false }),
    );
    expect(selectActiveSourcesMessageId(store.getState())).toBe("a_1");
    expect(store.getState().workspaceUi.isMobileSourcesSheetOpen).toBe(false);

    store.dispatch(
      openSourcesForMessage({ messageId: "a_1", openSheet: true }),
    );
    expect(store.getState().workspaceUi.isMobileSourcesSheetOpen).toBe(true);

    // Opening Canvas closes mobile sources sheet and hides desktop aside cleanly.
    store.dispatch(
      openCanvasArtifact({
        id: "canvas_1",
        title: "Notes",
        kind: "document",
        language: "markdown",
        content: "# Notes",
        updatedAt: 300,
      }),
    );
    expect(store.getState().workspaceUi.isMobileSourcesSheetOpen).toBe(false);
    const hiddenAsideHtml = renderWithProviders(
      store,
      createElement(WebSearchRightPanel),
    );
    expect(hiddenAsideHtml).not.toContain('aria-label="Sources panel"');

    // Opening PDF or switching conversations cleans up Sources UI state.
    store.dispatch(
      openSourcesForMessage({ messageId: "a_1", openSheet: true }),
    );
    store.dispatch(
      openPdfDocument({ documentId: "doc_9", chatId: "conv_sources" }),
    );
    expect(store.getState().workspaceUi.isMobileSourcesSheetOpen).toBe(false);

    store.dispatch(setActiveConversationId("conv_other"));
    expect(store.getState().workspaceUi.activeSourcesMessageId).toBeNull();
    store.dispatch(resetForNewChat());
    expect(store.getState().workspaceUi.isSourcesPanelCollapsed).toBe(false);
  });

  test("@Research Paper connector mention, SSE event parsing, live status, and ResearchPaperList UI work end-to-end", () => {
    const researchMention = CONNECTOR_MENTIONS.find(
      (item) => item.id === "research-paper",
    );
    expect(researchMention).toBeDefined();
    expect(researchMention?.token).toBe("@Research Paper");
    expect(researchMention?.category).toBe("Connector");
    expect(researchMention?.toolId).toBe("research-paper");

    const filtered = filterComposerMentions({
      value: "@res",
      mentionsDismissed: false,
      hasActiveConnectors: true,
      liveConnectors: [],
    });
    expect(filtered.some((m) => m.id === "research-paper")).toBe(true);
    expect(applyMentionInsertion("Compare @res", "@Research Paper")).toBe(
      "Compare @Research Paper ",
    );
    expect(
      detectManualMentionTool(
        "@Research Paper",
        "@Research Paper ",
      ),
    ).toBe("research-paper");
    expect(hasSendablePromptText("@Research Paper ")).toBe(false);
    expect(
      hasSendablePromptText(
        "@Research Paper llm inference engine optimization",
      ),
    ).toBe(true);
    expect(
      hasResearchPaperMention(
        "@Research Paper llm inference engine optimization",
      ),
    ).toBe(true);
    expect(
      cleanResearchPaperQuery(
        "@Research Paper llm inference engine optimization",
      ),
    ).toBe("llm inference engine optimization");
    expect(
      stripResearchPaperMentions(
        "Compare @Research Paper, then explain the result",
      ),
    ).toBe("Compare, then explain the result");

    const parsed = parseChatEvent({
      event: "search_results",
      data: JSON.stringify({
        queries: ["llm inference engine optimization"],
        provider: FIRECRAWL_RESEARCH_PROVIDER,
        truncated: false,
        partial: true,
        sources: [
          {
            url: "https://arxiv.org/abs/2505.01658",
            title:
              "A Survey on Inference Engines for Large Language Models: Perspectives on Optimization and Efficiency",
            publishedAt: "2025-05-03",
          },
        ],
        papers: [
          {
            paperId: "199451131439767123",
            primaryId: "arxiv:2505.01658",
            ids: { arxiv: ["2505.01658"] },
            title:
              "A Survey on Inference Engines for Large Language Models: Perspectives on Optimization and Efficiency",
            abstract:
              "Large language models (LLMs) are widely applied in chatbots, code generators, and search engines.",
            fullTextLicensed: true,
            authors: [
              "Sihyeong Park",
              "Sungryeol Jeon",
              "Chaelyn Lee",
              "Seokhun Jeon",
            ],
            createdDate: "2025-05-03",
            updateDate: "2025-11-27",
            score: 0.9915,
            url: "https://arxiv.org/abs/2505.01658",
          },
          {
            paperId: "8766921709131227451",
            primaryId: "pmid:41237023",
            ids: {
              doi: ["10.1109/TNNLS.2025.3628671"],
              pmid: ["41237023"],
            },
            title:
              "Survey on Efficient Large Language Models: Principles, Algorithms, Applications, and Open Issues.",
            abstract: "Core concepts underlying inference optimization.",
            fullTextLicensed: false,
            authors: ["Jian Cheng"],
            createdDate: "2026-05-01",
            score: 0.9829,
            url: "https://pubmed.ncbi.nlm.nih.gov/41237023/",
          },
        ],
      }),
    });
    expect(parsed.event).toBe("search_results");
    if (parsed.event === "search_results") {
      expect(parsed.data.papers).toHaveLength(2);
      expect(parsed.data.partial).toBe(true);
    }

    expect(
      resolveLiveAssistantStatus({
        isStreaming: true,
        hasContent: false,
        webSearch: {
          status: "searching",
          provider: FIRECRAWL_RESEARCH_PROVIDER,
          queries: ["llm inference engine optimization"],
          sources: [],
          papers: [],
          truncated: false,
        },
      }),
    ).toEqual({
      key: "research:llm inference engine optimization",
      phase: "searching",
      label: "Searching research papers...",
      detail: 'for "llm inference engine optimization"',
    });

    const store = makeStore();
    if (parsed.event === "search_results") {
      store.dispatch(setWebSearchResults(parsed.data));
    }
    const researchWebSearch = store.getState().chatStream.webSearch!;
    expect(researchWebSearch.papers).toHaveLength(2);

    const cardHtml = renderToStaticMarkup(
      createElement(WebSearchCard, {
        webSearch: researchWebSearch,
      }),
    );
    expect(cardHtml).toContain("Research Papers");
    expect(cardHtml).toContain(
      "The provider could not complete the search; these results may be incomplete.",
    );
    expect(cardHtml).toContain("2 papers");
    expect(cardHtml).toContain("arXiv:2505.01658");
    expect(cardHtml).toContain("99%");
    expect(cardHtml).toContain("Sihyeong Park, Sungryeol Jeon, Chaelyn Lee +1");
    expect(cardHtml).toContain('href="https://arxiv.org/abs/2505.01658"');
    expect(cardHtml).toContain('href="https://arxiv.org/pdf/2505.01658"');
    expect(cardHtml).toContain("PMID:41237023");
    expect(cardHtml).toContain(
      'href="https://doi.org/10.1109/TNNLS.2025.3628671"',
    );
  });
});
