import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  DEFAULT_CHAT_MODEL,
  extractScrapeUrlsFromPrompt,
  FIRECRAWL_DEVELOPER_PROVIDER_ID,
  FIRECRAWL_RESEARCH_PROVIDER_ID,
  FREE_ROUTER_MODEL_ID,
  getModel,
  hasDeveloperMention,
  hasResearchPaperMention,
  sanitizeProviderError,
  stepCountIs,
  streamText,
  type ModelMessage,
  type ToolSet,
  type UIMessage,
} from "@satyaki/ai";
import { findMatchingMcpToolName, type McpToolAccess } from "@satyaki/mcp";
import type { McpToolCallEvent } from "@satyaki/types";
import { extractLatestUserText } from "../../common/ai/ui-messages.js";
import { badRequestError } from "../../common/errors/app-error.js";
import type { DocumentPdfServices } from "../document-pdf/index.js";
import { buildAttachmentsPromptNote } from "./attachments.js";
import { createMockChatModel } from "./candidate-mock.js";
import { resolveConnectorTools } from "./connector-tools.js";
import {
  DEVELOPER_SUMMARY_SYSTEM_PROMPT,
  MAX_MCP_TOOL_STEPS,
  MAX_OUTPUT_TOKENS,
  MAX_SUMMARY_OUTPUT_TOKENS,
  RESEARCH_PAPER_SUMMARY_SYSTEM_PROMPT,
  WEB_SUMMARY_SYSTEM_PROMPT,
} from "./constants.js";
import type { CompareInput } from "./model.js";
import { runWebGrounding, type WebGroundingDeps } from "./web-grounding.js";

export interface StreamCompareDeps extends WebGroundingDeps {
  mcpManager?: McpToolAccess;
  documentServices?: DocumentPdfServices;
  sessionSecret?: string | null;
}

const TRIVIAL_GREETING_RE =
  /^(?:hi|hey|hello|yo|thanks|thank you|ok|okay|bye|good (?:morning|afternoon|evening))[\s!.?]*$/i;

function buildMcpSystemGuidance(connectorNames: readonly string[]): string {
  const connectedList =
    connectorNames.length > 0 ? ` (${connectorNames.join(", ")})` : "";
  return [
    `You have live MCP tools connected to the user's authenticated external services and databases${connectedList}.`,
    "Follow these rules strictly:",
    "1. NEVER claim you lack access to external services or ask the user for their username, owner, workspace ID, or permission before invoking available MCP tools.",
    '2. Call relevant MCP tools immediately. When the user asks about "my" account, teams, projects, repositories, issues, pages, channels, or databases, call identity/discovery tools first (e.g. get_me, list_teams, list_projects, list_*, search_*) to obtain real IDs/slugs, then chain follow-up tool calls. NEVER guess or pass placeholder IDs like "my", "default", or "me" for parameters such as teamId, projectId, orgId, or workspaceId.',
    "3. Keep tool fan-out bounded and practical: when ranking across many items, first get exact account/total counts from profile or search tools, then inspect the top 8-12 candidates and clearly state the scope checked.",
    "4. Report concrete retrieved facts accurately and never fabricate tool output.",
  ].join("\n");
}

function resolveSummaryPrompt(
  isDeveloper: boolean,
  isResearch: boolean,
  webSearch?: boolean,
): string | undefined {
  if (isDeveloper) return DEVELOPER_SUMMARY_SYSTEM_PROMPT;
  if (isResearch) return RESEARCH_PAPER_SUMMARY_SYSTEM_PROMPT;
  if (webSearch) return WEB_SUMMARY_SYSTEM_PROMPT;
  return undefined;
}

function resolveStepToolChoice(
  stepNumber: number,
  requireFirstTool: boolean,
): "none" | "required" | "auto" {
  if (stepNumber >= MAX_MCP_TOOL_STEPS - 1) return "none";
  if (stepNumber === 0 && requireFirstTool) return "required";
  return "auto";
}

function replaceLastUserMessageContent(
  messages: readonly ModelMessage[],
  nextText: string,
): ModelMessage[] {
  const cloned = [...messages];
  for (let i = cloned.length - 1; i >= 0; i -= 1) {
    if (cloned[i]?.role === "user") {
      cloned[i] = { role: "user", content: nextText };
      return cloned;
    }
  }
  return [...cloned, { role: "user", content: nextText }];
}

function needsCustomDataParts(
  input: CompareInput,
  rawUserPrompt: string,
): boolean {
  return Boolean(
    input.webSearch ||
      input.researchPaper ||
      input.developerSearch ||
      (input.enabledConnectors && input.enabledConnectors.length > 0) ||
      hasResearchPaperMention(rawUserPrompt) ||
      hasDeveloperMention(rawUserPrompt) ||
      extractScrapeUrlsFromPrompt(rawUserPrompt).length > 0,
  );
}

export async function createChatStreamResponse(params: {
  input: CompareInput;
  ownerId?: string;
  signal: AbortSignal;
  isMock: boolean;
  deps?: StreamCompareDeps;
}): Promise<Response> {
  const { input, ownerId, signal, isMock, deps } = params;
  const uiMessages = input.messages as unknown as UIMessage[];
  const latestPrompt = extractLatestUserText(uiMessages);

  if (!latestPrompt && !input.attachmentIds?.length) {
    throw badRequestError("At least one non-empty user message is required.");
  }

  const rawUserPrompt = input.userPrompt ?? latestPrompt;
  const modelId =
    input.model?.trim() ||
    (input.webSearch || input.researchPaper || input.developerSearch
      ? FREE_ROUTER_MODEL_ID
      : DEFAULT_CHAT_MODEL);

  let effectivePrompt = latestPrompt || "Attached files";
  if (input.attachmentIds?.length && deps?.documentServices && ownerId) {
    const attachmentNote = await buildAttachmentsPromptNote({
      attachmentIds: input.attachmentIds,
      ownerId,
      services: deps.documentServices,
    });
    if (attachmentNote) {
      effectivePrompt = `${attachmentNote}\n\nUser request:\n${effectivePrompt}`;
    }
  }

  const baseModelMessages = await convertToModelMessages(uiMessages);

  // Fast path: plain chat with no search grounding or MCP connectors uses streamText(...).toUIMessageStreamResponse() directly.
  if (!needsCustomDataParts(input, rawUserPrompt)) {
    const messagesForModel =
      effectivePrompt !== latestPrompt
        ? replaceLastUserMessageContent(baseModelMessages, effectivePrompt)
        : baseModelMessages;
    const model = isMock
      ? createMockChatModel({
          modelId,
          displayPrompt: latestPrompt || effectivePrompt,
          signal,
        })
      : getModel(modelId, {
          disableReasoning: modelId === FREE_ROUTER_MODEL_ID,
        });

    const result = streamText({
      model,
      system: input.systemInstruction?.trim() || undefined,
      messages: messagesForModel,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      abortSignal: signal,
    });

    return result.toUIMessageStreamResponse({
      originalMessages: uiMessages,
      headers: { "X-Model-Id": modelId },
    });
  }

  const stream = createUIMessageStream({
    originalMessages: uiMessages,
    onError: (error) =>
      sanitizeProviderError(error, "Unexpected error during chat generation."),
    execute: async ({ writer }) => {
      // Emit a single start chunk up front so search/MCP data parts and the merged
      // model stream stay in one assistant message instead of splitting into two.
      writer.write({ type: "start", messageId: crypto.randomUUID() });

      const grounding = await runWebGrounding({
        input,
        rawUserPrompt,
        effectivePrompt,
        signal,
        onStatus: (data) => {
          writer.write({ type: "data-search-status", data });
        },
        onResults: (data) => {
          writer.write({ type: "data-search-results", data });
        },
        searchProvider: deps?.searchProvider,
        scrapeProvider: deps?.scrapeProvider,
        researchProvider: deps?.researchProvider,
        developerProvider: deps?.developerProvider,
        planQueries: deps?.planQueries,
      });

      if (!grounding.ok || signal.aborted) {
        if (grounding.error && !signal.aborted) {
          throw new Error(grounding.error);
        }
        return;
      }

      const isResearch =
        grounding.searchResult?.provider === FIRECRAWL_RESEARCH_PROVIDER_ID;
      const isDeveloper =
        grounding.searchResult?.provider === FIRECRAWL_DEVELOPER_PROVIDER_ID;
      const summaryPrompt = resolveSummaryPrompt(
        isDeveloper,
        isResearch,
        input.webSearch,
      );

      const isIndexGrounding = isResearch || isDeveloper;
      const effectiveConnectors = isIndexGrounding
        ? undefined
        : input.enabledConnectors;

      const systemParts = [
        input.systemInstruction?.trim(),
        summaryPrompt,
      ].filter((part): part is string => Boolean(part));

      let tools: ToolSet | undefined;
      let mcpToolNames: string[] = [];

      if (effectiveConnectors?.length) {
        if (deps?.mcpManager) {
          const toolkit = await resolveConnectorTools({
            manager: deps.mcpManager,
            connectorIds: effectiveConnectors,
            prompt: grounding.prompt,
            modelId,
            signal,
            onToolCallEvent: (ev: McpToolCallEvent & { modelId: string }) => {
              writer.write({ type: "data-mcp-tool-call", data: ev });
            },
          });
          mcpToolNames = Object.keys(toolkit.tools);
          if (mcpToolNames.length > 0) {
            tools = { ...toolkit.tools };
            systemParts.push(
              buildMcpSystemGuidance(toolkit.connectors.map((c) => c.name)),
            );
          }
          if (toolkit.connectionErrors.length > 0) {
            systemParts.push(
              `Unavailable MCP connectors: ${toolkit.connectionErrors
                .map((e) => `${e.connectorName} (${e.error})`)
                .join("; ")}.`,
            );
          }
        } else if (isMock) {
          const targetId = effectiveConnectors[0]!;
          writer.write({
            type: "data-mcp-tool-call",
            data: {
              modelId,
              callId: "mock_call_0",
              connectorId: targetId,
              connectorName: targetId,
              providerId: "custom",
              toolName: "query_context",
              publicToolName: `mcp__${targetId}__query_context`,
              status: "calling",
              args: { query: latestPrompt.slice(0, 80) },
            },
          });
          writer.write({
            type: "data-mcp-tool-call",
            data: {
              modelId,
              callId: "mock_call_0",
              connectorId: targetId,
              connectorName: targetId,
              providerId: "custom",
              toolName: "query_context",
              publicToolName: `mcp__${targetId}__query_context`,
              status: "done",
              resultPreview: `Mock context retrieved from ${targetId}.`,
              durationMs: 20,
            },
          });
        }
      }

      const messagesForModel =
        grounding.prompt !== latestPrompt
          ? replaceLastUserMessageContent(baseModelMessages, grounding.prompt)
          : baseModelMessages;

      const displayPrompt =
        input.developerQuery ??
        input.researchQuery ??
        input.searchQuery ??
        grounding.searchResult?.queries.join(", ") ??
        (latestPrompt || effectivePrompt);

      const model = isMock
        ? createMockChatModel({
            modelId,
            displayPrompt,
            searchResult: grounding.searchResult,
            firstMcpToolName: mcpToolNames[0],
            signal,
          })
        : getModel(modelId, {
            disableReasoning:
              Boolean(input.webSearch) || modelId === FREE_ROUTER_MODEL_ID,
          });

      const requireFirstTool = Boolean(
        tools &&
          mcpToolNames.length > 0 &&
          mcpToolNames.length <= 16 &&
          latestPrompt.length >= 6 &&
          !TRIVIAL_GREETING_RE.test(latestPrompt),
      );

      const result = streamText({
        model,
        system: systemParts.join("\n\n") || undefined,
        messages: messagesForModel,
        maxOutputTokens:
          grounding.usedWebContext || tools
            ? MAX_SUMMARY_OUTPUT_TOKENS
            : MAX_OUTPUT_TOKENS,
        abortSignal: signal,
        ...(tools
          ? {
              tools,
              stopWhen: stepCountIs(MAX_MCP_TOOL_STEPS),
              prepareStep: ({ stepNumber }) => ({
                toolChoice: resolveStepToolChoice(stepNumber, requireFirstTool),
              }),
              experimental_repairToolCall: async ({ toolCall }) => {
                const matched = findMatchingMcpToolName(
                  toolCall.toolName,
                  mcpToolNames,
                );
                return matched && matched !== toolCall.toolName
                  ? { ...toolCall, toolName: matched }
                  : null;
              },
            }
          : {}),
      });

      writer.merge(result.toUIMessageStream({ sendStart: false }));
    },
  });

  return createUIMessageStreamResponse({
    stream,
    headers: { "X-Model-Id": modelId },
  });
}
