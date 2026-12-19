import {
  DEFAULT_CHAT_MODEL,
  FIRECRAWL_DEVELOPER_PROVIDER_ID,
  FIRECRAWL_RESEARCH_PROVIDER_ID,
  FREE_ROUTER_MODEL_ID,
  type CompareEvent,
  type WebSearchResultData,
} from "@satyaki/ai";
import type { McpToolAccess } from "@satyaki/mcp";
import type { DocumentPdfServices } from "../document-pdf/index.js";
import { buildAttachmentsPromptNote } from "./attachments.js";
import { streamMockCandidateOutput } from "./candidate-mock.js";
import { streamLiveCandidate } from "./candidate-live.js";
import {
  MAX_OUTPUT_TOKENS,
  MAX_SUMMARY_OUTPUT_TOKENS,
  DEVELOPER_SUMMARY_SYSTEM_PROMPT,
  RESEARCH_PAPER_SUMMARY_SYSTEM_PROMPT,
  WEB_SUMMARY_SYSTEM_PROMPT,
} from "./constants.js";
import { runSingleCandidate, type CandidateExecutor } from "./event-stream.js";
import type { CompareInput } from "./model.js";
import { streamWebGrounding, type WebGroundingDeps } from "./web-grounding.js";

export interface StreamCompareDeps extends WebGroundingDeps {
  mcpManager?: McpToolAccess;
  documentServices?: DocumentPdfServices;
  sessionSecret?: string | null;
}

function buildIndexFallbackMarkdown(
  searchResult?: WebSearchResultData,
): string | undefined {
  const papers = searchResult?.papers;
  if (papers && papers.length > 0) {
    const topLines = papers.slice(0, 5).map((paper) => {
      const year = paper.createdDate ? ` (${paper.createdDate})` : "";
      const summary = paper.abstract
        ? ` — ${paper.abstract.slice(0, 200).trim()}${paper.abstract.length > 200 ? "..." : ""}`
        : "";
      return `- **[${paper.title}](${paper.url})** \`${paper.primaryId}\`${year}${summary}`;
    });
    return `Here are the top matching research papers retrieved:\n\n${topLines.join("\n")}`;
  }

  const developerResults = searchResult?.developerResults;
  if (developerResults && developerResults.length > 0) {
    const topLines = developerResults.slice(0, 5).map((item) => {
      const license = item.license ? ` · ${item.license}` : "";
      const excerpt = item.passages[0]?.text
        ? ` — ${item.passages[0].text.replace(/\s+/g, " ").slice(0, 200).trim()}${item.passages[0].text.length > 200 ? "..." : ""}`
        : "";
      return `- **[${item.title}](${item.url})** \`${item.kind}\`${license}${excerpt}`;
    });
    return `Here are the top matching developer sources retrieved:\n\n${topLines.join("\n")}`;
  }

  return undefined;
}

export async function* streamCompare(params: {
  input: CompareInput;
  ownerId?: string;
  signal: AbortSignal;
  isMock: boolean;
  deps?: StreamCompareDeps;
}): AsyncGenerator<CompareEvent> {
  const { input, ownerId, signal, isMock, deps } = params;

  if (signal.aborted) return;
  const services = deps?.documentServices;

  const modelId =
    input.model?.trim() ||
    (input.webSearch || input.researchPaper || input.developerSearch
      ? FREE_ROUTER_MODEL_ID
      : DEFAULT_CHAT_MODEL);
  const controller = new AbortController();
  const turnSignal = AbortSignal.any([signal, controller.signal]);
  try {
    let effectivePrompt = input.prompt;

    if (input.attachmentIds?.length && services && ownerId) {
      const attachmentNote = await buildAttachmentsPromptNote({
        attachmentIds: input.attachmentIds,
        ownerId,
        services,
      });
      if (attachmentNote) {
        effectivePrompt = `${attachmentNote}\n\nUser request:\n${effectivePrompt}`;
      }
    }

    if (turnSignal.aborted) return;
    const grounding = yield* streamWebGrounding({
      input,
      effectivePrompt,
      modelId,
      signal: turnSignal,
      searchProvider: deps?.searchProvider,
      scrapeProvider: deps?.scrapeProvider,
      researchProvider: deps?.researchProvider,
      developerProvider: deps?.developerProvider,
      planQueries: deps?.planQueries,
    });
    if (!grounding.ok) {
      return;
    }
    const isResearchGrounding =
      grounding.searchResult?.provider === FIRECRAWL_RESEARCH_PROVIDER_ID;
    const isDeveloperGrounding =
      grounding.searchResult?.provider === FIRECRAWL_DEVELOPER_PROVIDER_ID;
    const summarySystemPrompt = isDeveloperGrounding
      ? DEVELOPER_SUMMARY_SYSTEM_PROMPT
      : isResearchGrounding
        ? RESEARCH_PAPER_SUMMARY_SYSTEM_PROMPT
        : input.webSearch
          ? WEB_SUMMARY_SYSTEM_PROMPT
          : undefined;
    const isIndexGrounding = isResearchGrounding || isDeveloperGrounding;
    const effectiveConnectors = isIndexGrounding
      ? undefined
      : input.enabledConnectors;
    const indexFallback = isIndexGrounding
      ? buildIndexFallbackMarkdown(grounding.searchResult)
      : undefined;
    const executor: CandidateExecutor = isMock
      ? ({ prompt, signal: execSignal, emit }) =>
          streamMockCandidateOutput({
            modelId,
            prompt,
            displayPrompt:
              input.developerQuery ??
              input.researchQuery ??
              input.searchQuery ??
              grounding.searchResult?.queries.join(", ") ??
              input.prompt,
            searchResult: grounding.searchResult,
            enabledConnectors: effectiveConnectors,
            mcpManager: deps?.mcpManager,
            signal: execSignal,
            emit,
          })
      : ({ prompt, signal: execSignal, emit }) =>
          streamLiveCandidate({
            modelId,
            prompt,
            ...(summarySystemPrompt ? { system: summarySystemPrompt } : {}),
            ...(indexFallback
              ? { emptyResponseFallback: indexFallback }
              : {}),
            disableReasoning:
              Boolean(input.webSearch) || modelId === FREE_ROUTER_MODEL_ID,
            maxOutputTokens: grounding.usedWebContext
              ? MAX_SUMMARY_OUTPUT_TOKENS
              : MAX_OUTPUT_TOKENS,
            enabledConnectors: effectiveConnectors,
            mcpManager: deps?.mcpManager,
            signal: execSignal,
            emit,
          });

    yield* runSingleCandidate({
      prompt: grounding.prompt,
      signal: turnSignal,
      executor,
    });
  } finally {
    controller.abort();
  }
}
