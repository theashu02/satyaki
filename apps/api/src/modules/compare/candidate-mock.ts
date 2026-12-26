import {
  FIRECRAWL_DEVELOPER_PROVIDER_ID,
  FIRECRAWL_RESEARCH_PROVIDER_ID,
  type LanguageModel,
  type WebSearchResultData,
} from "@satyaki/ai";
import { waitAbortable } from "../../common/async/wait-abortable.js";

function buildNoResultsSentence(provider: string | undefined, preview: string): string {
  switch (provider) {
    case FIRECRAWL_RESEARCH_PROVIDER_ID:
      return `No matching research papers were found for "${preview}". `;
    case FIRECRAWL_DEVELOPER_PROVIDER_ID:
      return `No matching developer documentation was found for "${preview}". `;
    case "firecrawl":
      return `No readable content could be scraped for "${preview}". `;
    default:
      return `No web search results were found for "${preview}". `;
  }
}

function buildCitationSummarySentence(
  provider: string | undefined,
  preview: string,
): string {
  switch (provider) {
    case FIRECRAWL_RESEARCH_PROVIDER_ID:
      return `recent research papers on "${preview}" highlight key architectural optimizations and empirical benchmarks.`;
    case FIRECRAWL_DEVELOPER_PROVIDER_ID:
      return `developer documentation for "${preview}" provides implementation guidance and examples.`;
    case "firecrawl":
      return `the scraped page content for "${preview}" provides live website details.`;
    default:
      return `verified sources for "${preview}" highlight up-to-date reference guidance.`;
  }
}

function buildMockChunks(params: {
  modelId: string;
  displayPrompt: string;
  searchResult?: WebSearchResultData;
}): string[] {
  const { modelId, displayPrompt, searchResult } = params;
  const preview = displayPrompt.trim().slice(0, 60);

  if (!searchResult) {
    return [
      `[${modelId}] `,
      `Key analysis for "${preview}": `,
      "modular decomposition keeps boundaries explicit, ",
      "concurrent execution lowers tail latency, ",
      "and structured evaluation verifies quality.",
    ];
  }

  if (searchResult.sources.length === 0) {
    return [
      `[${modelId}] `,
      buildNoResultsSentence(searchResult.provider, preview),
      "Try refining your request or broadening your search terms.",
    ];
  }

  const first = searchResult.sources[0]!;
  const second = searchResult.sources[1];
  const firstLabel = first.title || first.url;
  const citationLine = second
    ? `According to [${firstLabel}](${first.url}) and [${second.title || second.url}](${second.url}), `
    : `According to [${firstLabel}](${first.url}), `;

  return [
    `[${modelId}] `,
    citationLine,
    buildCitationSummarySentence(searchResult.provider, preview),
  ];
}

export function createMockChatModel(params: {
  modelId: string;
  displayPrompt: string;
  searchResult?: WebSearchResultData;
  firstMcpToolName?: string;
  signal: AbortSignal;
}): LanguageModel {
  const { modelId, displayPrompt, searchResult, firstMcpToolName, signal } =
    params;
  const chunks = buildMockChunks({ modelId, displayPrompt, searchResult });
  let step = 0;

  const usage = {
    inputTokens: {
      total: Math.max(8, displayPrompt.split(/\s+/).length * 2),
      noCache: Math.max(8, displayPrompt.split(/\s+/).length * 2),
      cacheRead: undefined,
      cacheWrite: undefined,
    },
    outputTokens: {
      total: chunks.length * 6,
      text: chunks.length * 6,
      reasoning: undefined,
    },
  };

  return {
    specificationVersion: "v4",
    provider: "mock",
    modelId,
    supportedUrls: {},
    async doGenerate() {
      return {
        content: [{ type: "text" as const, text: chunks.join("") }],
        finishReason: { unified: "stop" as const, raw: "stop" },
        usage,
        warnings: [],
      };
    },
    async doStream() {
      step += 1;
      const shouldCallTool = step === 1 && Boolean(firstMcpToolName);

      const stream = new ReadableStream({
        async start(controller) {
          if (!(await waitAbortable(15, signal))) {
            controller.close();
            return;
          }

          if (shouldCallTool && firstMcpToolName) {
            controller.enqueue({
              type: "tool-call",
              toolCallId: `mock_${firstMcpToolName}`,
              toolName: firstMcpToolName,
              input: JSON.stringify({ query: displayPrompt }),
            });
            controller.enqueue({
              type: "finish",
              finishReason: {
                unified: "tool-calls",
                raw: "tool_calls",
              },
              usage,
            });
            controller.close();
            return;
          }

          controller.enqueue({ type: "text-start", id: "mock-txt" });
          for (const delta of chunks) {
            if (signal.aborted) break;
            controller.enqueue({
              type: "text-delta",
              id: "mock-txt",
              delta,
            });
            if (!(await waitAbortable(10, signal))) break;
          }
          controller.enqueue({ type: "text-end", id: "mock-txt" });
          controller.enqueue({
            type: "finish",
            finishReason: { unified: "stop", raw: "stop" },
            usage,
          });
          controller.close();
        },
      });

      return { stream };
    },
  } as unknown as LanguageModel;
}
