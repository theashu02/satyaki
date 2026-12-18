import {
  DEFAULT_CHAT_MODEL,
  FREE_ROUTER_MODEL_ID,
  type CompareEvent,
  type LanguageModel,
} from "@satyaki/ai";
import type { DocumentAgentServices } from "@satyaki/ai-agents";
import type { McpToolAccess } from "@satyaki/mcp";
import {
  buildAttachmentsPromptNote,
  createPdfContext,
  shouldRunPdfAgent,
} from "./document-agent-candidate/context.js";
import { streamMockCandidateOutput } from "./candidate-mock.js";
import { streamLiveCandidate } from "./candidate-live.js";
import {
  MAX_OUTPUT_TOKENS,
  MAX_SUMMARY_OUTPUT_TOKENS,
  WEB_SUMMARY_SYSTEM_PROMPT,
} from "./constants.js";
import { runSingleCandidate, type CandidateExecutor } from "./event-stream.js";
import type { CompareInput } from "./model.js";
import { streamWebGrounding, type WebGroundingDeps } from "./web-grounding.js";

export interface StreamCompareDeps extends WebGroundingDeps {
  mcpManager?: McpToolAccess;
  documentServices?: DocumentAgentServices;
  pdfAgentModelOverride?: LanguageModel;
  sessionSecret?: string | null;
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
  const forceLatexPdfAgent = await shouldRunPdfAgent(input, ownerId, services);
  if (signal.aborted) return;
  const pdfContext =
    services && ownerId && (forceLatexPdfAgent || input.agentMode === "auto")
      ? createPdfContext(input, ownerId, services, deps?.pdfAgentModelOverride)
      : undefined;

  const modelId =
    input.model?.trim() ||
    (input.webSearch ? FREE_ROUTER_MODEL_ID : DEFAULT_CHAT_MODEL);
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
      planQueries: deps?.planQueries,
    });
    if (!grounding.ok) {
      return;
    }
    const executor: CandidateExecutor = isMock
      ? ({ prompt, signal: execSignal, emit }) =>
          streamMockCandidateOutput({
            modelId,
            prompt,
            displayPrompt: input.searchQuery ?? input.prompt,
            searchResult: grounding.searchResult,
            enabledConnectors: input.enabledConnectors,
            mcpManager: deps?.mcpManager,
            latexPdfMockContext: forceLatexPdfAgent
              ? { documentId: input.activeArtifactId }
              : undefined,
            signal: execSignal,
            emit,
          })
      : ({ prompt, signal: execSignal, emit }) =>
          streamLiveCandidate({
            modelId,
            prompt,
            ...(input.webSearch ? { system: WEB_SUMMARY_SYSTEM_PROMPT } : {}),
            disableReasoning:
              Boolean(input.webSearch) || modelId === FREE_ROUTER_MODEL_ID,
            maxOutputTokens: grounding.usedWebContext
              ? MAX_SUMMARY_OUTPUT_TOKENS
              : MAX_OUTPUT_TOKENS,
            enabledConnectors: input.enabledConnectors,
            mcpManager: deps?.mcpManager,
            latexPdfContext: forceLatexPdfAgent ? pdfContext : undefined,
            handoffLatexPdfContext: forceLatexPdfAgent ? undefined : pdfContext,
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
