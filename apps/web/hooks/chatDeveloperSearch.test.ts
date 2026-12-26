import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  cleanDeveloperQuery,
  hasSendablePromptText,
  stripDeveloperMentions,
} from "../common";
import {
  detectManualMentionTool,
  filterComposerMentions,
} from "../components/gemini/composer/composerMentionUtils";
import { WebSearchCard } from "../components/gemini/chat/webSearchCard";
import { WebSearchSourcesTriggerChip } from "../components/gemini/chat/webSearchSourcesPanel";
import { resolveLiveAssistantStatus } from "../lib/gemini/liveStatus";
import { buildPromptWithContext, resolveTurnMode } from "./chat/helpers";
import { deriveMessageViewFromParts } from "./chat/uiMessageParts";
import { makeStore } from "../store";
import { Provider } from "react-redux";

describe("developer search composer, routing, and UI", () => {
  test("offers @Developer, auto-detects manual typing, strips mention, and requires a non-empty query", () => {
    const mentions = filterComposerMentions({
      value: "Use @Dev",
      mentionsDismissed: false,
      hasActiveConnectors: false,
      liveConnectors: [],
    });

    expect(mentions.some((mention) => mention.token === "@Developer")).toBe(
      true,
    );
    expect(detectManualMentionTool("@Developer", "@Developer ")).toBe(
      "developer-search",
    );
    expect(stripDeveloperMentions("@Developer Bun filesystem docs")).toBe(
      "Bun filesystem docs",
    );
    expect(hasSendablePromptText("@Developer ")).toBe(false);
    expect(hasSendablePromptText("@Developer Bun filesystem docs")).toBe(
      true,
    );
    expect(cleanDeveloperQuery("@Developer Bun filesystem docs")).toBe(
      "Bun filesystem docs",
    );
  });

  test("resolves developer turn mode and omits preferred tool hint from prompt context", () => {
    const mode = resolveTurnMode({
      prompt: "@Developer llm inference optimization",
      baseTool: null,
    });
    expect(mode).toEqual({
      toolUsed: "developer-search",
      isImageTurn: false,
      isResearchPaperTurn: false,
      isDeveloperSearchTurn: true,
      isWebSearchTurn: false,
      isIndexTurn: true,
    });

    const prompt = buildPromptWithContext({
      userContent: "@Developer llm inference optimization",
      activeGem: null,
      customInstructions: "",
      toolUsed: "developer-search",
    });
    expect(prompt).toBe("llm inference optimization");
    expect(prompt).not.toContain("Preferred tool focus");
  });

  test("derives developer results from UIMessage parts and renders DeveloperSearchResultList, trigger chip, and live status", () => {
    const derived = deriveMessageViewFromParts(
      [
        {
          type: "data-search-results",
          data: {
            queries: ["Bun filesystem"],
            sources: [
              {
                url: "https://docs.example.dev/fs",
                title: "Bun filesystem",
                snippet: "Read files asynchronously.",
              },
            ],
            developerResults: [
              {
                id: "doc:https://docs.example.dev/fs",
                kind: "doc",
                url: "https://docs.example.dev/fs",
                title: "Bun filesystem",
                license: "MIT",
                passages: [
                  {
                    text: "Use Bun.file for asynchronous file access.",
                    citationUrl: "https://docs.example.dev/fs#read",
                  },
                  {
                    text: "Use Bun.write to persist buffers.",
                    citationUrl: "https://docs.example.dev/fs#write",
                  },
                ],
              },
            ],
            truncated: true,
            provider: "firecrawl-developer",
          },
        },
      ],
      { id: "msg_dev_1" },
    );

    const searchData = derived.webSearch!;
    expect(searchData.developerResults?.[0]?.passages[0]?.citationUrl).toBe(
      "https://docs.example.dev/fs#read",
    );

    const status = resolveLiveAssistantStatus({
      isStreaming: true,
      hasContent: false,
      webSearch: {
        status: "searching",
        queries: ["Bun filesystem"],
        sources: [],
        developerResults: [],
        truncated: false,
        provider: "firecrawl-developer",
      },
    });
    expect(status).toEqual({
      key: "developer:Bun filesystem",
      phase: "searching",
      label: "Searching developer docs...",
      detail: 'for "Bun filesystem"',
    });

    const cardHtml = renderToStaticMarkup(
      createElement(WebSearchCard, {
        webSearch: {
          status: "done",
          queries: searchData.queries,
          sources: searchData.sources,
          developerResults: searchData.developerResults,
          provider: "firecrawl-developer",
          truncated: true,
        },
      }),
    );

    expect(cardHtml).toContain("Developer Sources");
    expect(cardHtml).toContain("Doc");
    expect(cardHtml).toContain("MIT");
    expect(cardHtml).toContain('href="https://docs.example.dev/fs#read"');
    expect(cardHtml).toContain("Read 2 excerpts");
    expect(cardHtml).toContain(
      "Some developer results or excerpts were truncated.",
    );

    const store = makeStore();
    const chipHtml = renderToStaticMarkup(
      createElement(
        Provider,
        { store, children: null },
        createElement(WebSearchSourcesTriggerChip, {
          messageId: "msg_dev_1",
          webSearch: {
            status: "done",
            queries: searchData.queries,
            sources: searchData.sources,
            developerResults: searchData.developerResults,
            provider: "firecrawl-developer",
            truncated: false,
          },
        }),
      ),
    );
    expect(chipHtml).toContain("Developer Sources · 1");
  });
});
