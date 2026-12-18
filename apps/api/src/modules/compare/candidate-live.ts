import type { EmitCompareEvent } from "./event-stream.js";
import { getModel, streamChatResponse, type ToolSet } from "@satyaki/ai";
import { findMatchingMcpToolName, type McpToolAccess } from "@satyaki/mcp";
import { resolveConnectorTools } from "./connector-tools.js";
import { ModelOutput } from "./model-output.js";
import { buildPdfAgentHandoffTool } from "./document-agent-candidate/handoff.js";
import { runLatexPdfAgentStream } from "./document-agent-candidate/stream.js";
import type { LatexPdfCandidateContext } from "./document-agent-candidate/types.js";
import {
  MAX_MCP_TOOL_STEPS,
  MAX_OUTPUT_TOKENS,
  MAX_SUMMARY_OUTPUT_TOKENS,
} from "./constants.js";

const TRIVIAL_GREETING_RE =
  /^(?:hi|hey|hello|yo|thanks|thank you|ok|okay|bye|good (?:morning|afternoon|evening))[\s!.?]*$/i;

function buildMcpSystemGuidance(connectorNames: readonly string[]): string {
  const connectedList =
    connectorNames.length > 0 ? ` (${connectorNames.join(", ")})` : "";
  return [
    `You have live MCP tools connected to the user's authenticated external services and databases${connectedList}.`,
    "Follow these rules strictly:",
    "1. NEVER claim you lack access to external services or ask the user for their username, owner, workspace ID, or permission before invoking available MCP tools.",
    "2. Call relevant MCP tools immediately. When the user asks about 'my' account, repositories, issues, pages, channels, or databases, call identity/discovery tools first (e.g. get_me, list_*, search_*) to obtain the authenticated user and resources, then chain follow-up tool calls as needed.",
    "3. Keep tool fan-out bounded and practical: when ranking across many items (for example, 'most committed repo'), first get exact account/total counts from profile or search tools, then inspect the top 8-12 most recently updated or largest candidates and clearly state the exact scope checked.",
    "4. Report concrete retrieved facts accurately and never fabricate tool output.",
  ].join("\n");
}

function shouldRequireInitialMcpTool(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed || TRIVIAL_GREETING_RE.test(trimmed)) {
    return false;
  }
  return trimmed.length >= 6;
}

export async function streamLiveCandidate(params: {
  modelId: string;
  prompt: string;
  system?: string;
  disableReasoning?: boolean;
  maxOutputTokens?: number;
  enabledConnectors?: readonly string[];
  mcpManager?: McpToolAccess;
  latexPdfContext?: LatexPdfCandidateContext;
  handoffLatexPdfContext?: LatexPdfCandidateContext;
  signal: AbortSignal;
  emit: EmitCompareEvent;
}): Promise<void> {
  const {
    modelId,
    prompt,
    system,
    disableReasoning = false,
    maxOutputTokens = MAX_OUTPUT_TOKENS,
    enabledConnectors,
    mcpManager,
    latexPdfContext,
    handoffLatexPdfContext,
    signal,
    emit,
  } = params;

  if (latexPdfContext) {
    await runLatexPdfAgentStream({
      modelId,
      prompt,
      latexPdfContext,
      disableReasoning,
      signal,
      emit,
    });
    return;
  }

  const output = new ModelOutput(modelId, emit);

  try {
    let tools: ToolSet | undefined;
    const systemNotes = system ? [system] : [];

    let mcpToolNames: string[] = [];

    if (handoffLatexPdfContext) {
      tools = {
        handoff_pdf_agent: buildPdfAgentHandoffTool({
          modelId,
          context: handoffLatexPdfContext,
          disableReasoning,
          signal,
          emit,
        }),
      };
    }

    if (enabledConnectors?.length && mcpManager) {
      const toolkit = await resolveConnectorTools({
        manager: mcpManager,
        connectorIds: enabledConnectors,
        prompt,
        modelId,
        signal,
        emit,
      });

      mcpToolNames = Object.keys(toolkit.tools);
      if (mcpToolNames.length > 0) {
        tools = { ...(tools ?? {}), ...toolkit.tools };
        systemNotes.push(
          buildMcpSystemGuidance(toolkit.connectors.map((c) => c.name)),
        );
      }
      if (toolkit.connectionErrors.length > 0) {
        systemNotes.push(
          `Unavailable MCP connectors: ${toolkit.connectionErrors
            .map((e) => `${e.connectorName} (${e.error})`)
            .join("; ")}.`,
        );
      }
    }

    const effectiveSystem = systemNotes.join("\n\n") || undefined;

    const availableToolNames = tools ? Object.keys(tools) : [];
    const requireFirstTool = Boolean(
      tools &&
      mcpToolNames.length > 0 &&
      availableToolNames.length <= 16 &&
      shouldRequireInitialMcpTool(prompt),
    );
    const stream = streamChatResponse({
      model: getModel(modelId, { disableReasoning }),
      prompt,
      system: effectiveSystem,
      signal,
      maxOutputTokens: tools
        ? Math.max(maxOutputTokens, MAX_SUMMARY_OUTPUT_TOKENS)
        : maxOutputTokens,
      toolPolicy: tools
        ? {
            tools,
            maxSteps: MAX_MCP_TOOL_STEPS,
            requireFirstTool,
            repairName: (name) =>
              findMatchingMcpToolName(name, availableToolNames),
          }
        : undefined,
    });
    await output.consume(stream, signal);

    if (signal.aborted) {
      return;
    }

    await output.finish();
  } catch (error) {
    if (!signal.aborted) await output.fail(error);
  }
}
