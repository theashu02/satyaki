import {
  getModel,
  isStepCount,
  sanitizeProviderError,
  streamText,
  type CompareEvent,
  type ModelUsage,
  type ToolSet,
} from "@satyaki/ai";
import {
  buildAiSdkMcpTools,
  findMatchingMcpToolName,
  type McpConnectorManager,
} from "@satyaki/mcp";
import {
  formatErrorMessage,
  waitAbortable,
} from "../../common/async/async-event-queue.js";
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

export type { LatexPdfCandidateContext } from "./document-agent-candidate/types.js";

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

function isRetryableStreamError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    isRetryable?: unknown;
    statusCode?: unknown;
    code?: unknown;
    message?: unknown;
  };
  if (err.isRetryable === true) return true;
  if (
    err.statusCode === 429 ||
    err.statusCode === 502 ||
    err.statusCode === 503 ||
    err.code === 429 ||
    err.code === 502
  ) {
    return true;
  }
  if (typeof err.message === "string") {
    const lower = err.message.toLowerCase();
    return (
      lower.includes("provider returned an empty response") ||
      lower.includes("temporarily rate-limited")
    );
  }
  return false;
}

export async function streamLiveCandidate(params: {
  modelId: string;
  prompt: string;
  system?: string;
  disableReasoning?: boolean;
  maxOutputTokens?: number;
  enabledConnectors?: readonly string[];
  mcpManager?: McpConnectorManager;
  latexPdfContext?: LatexPdfCandidateContext;
  handoffLatexPdfContext?: LatexPdfCandidateContext;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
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

  const startedAt = performance.now();
  let ttftMs: number | null = null;
  let hasOutput = false;
  let hasMeaningfulOutput = false;
  let usage: ModelUsage = { inputTokens: 0, outputTokens: 0 };

  try {
    let tools: ToolSet | undefined;
    let effectiveSystem = system;
    const systemNotes: string[] = [];
    if (effectiveSystem) systemNotes.push(effectiveSystem);

    let mcpToolNames: string[] = [];

    if (handoffLatexPdfContext) {
      tools = {
        ...(tools ?? {}),
        handoff_pdf_agent: buildPdfAgentHandoffTool({
          modelId,
          context: handoffLatexPdfContext,
          disableReasoning,
          signal,
          emit,
        }),
      };
    }

    const allowExternalMcp = Boolean(
      enabledConnectors && enabledConnectors.length > 0 && mcpManager,
    );

    if (allowExternalMcp && enabledConnectors && mcpManager) {
      const toolkit = await buildAiSdkMcpTools({
        manager: mcpManager,
        connectorIds: enabledConnectors,
        prompt,
        signal,
        onToolEvent: (ev) =>
          emit({ event: "mcp_tool_call", data: { modelId, ...ev } }),
      });

      for (const connErr of toolkit.connectionErrors) {
        emit({
          event: "mcp_tool_call",
          data: {
            modelId,
            callId: `conn_err_${connErr.connectorId}`,
            connectorId: connErr.connectorId,
            connectorName: connErr.connectorName,
            providerId: connErr.providerId,
            toolName: "connect",
            publicToolName: "connect",
            status: "error",
            error: connErr.error,
          },
        });
      }

      if (Object.keys(toolkit.tools).length > 0) {
        mcpToolNames = Object.keys(toolkit.tools);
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

    if (systemNotes.length > 0) {
      effectiveSystem = systemNotes.join("\n\n");
    }

    const availableToolNames = tools ? Object.keys(tools) : [];
    const requireFirstTool = Boolean(
      tools &&
      mcpToolNames.length > 0 &&
      availableToolNames.length <= 16 &&
      shouldRequireInitialMcpTool(prompt),
    );
    const maxAttempts = tools ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const result = streamText({
          model: getModel(modelId, { disableReasoning }),
          ...(effectiveSystem ? { system: effectiveSystem } : {}),
          prompt,
          ...(tools
            ? {
                tools,
                temperature: 0.2,
                stopWhen: isStepCount(MAX_MCP_TOOL_STEPS),
                prepareStep: ({ stepNumber }) => {
                  if (stepNumber >= MAX_MCP_TOOL_STEPS - 1) {
                    return { toolChoice: "none" };
                  }
                  return {
                    toolChoice:
                      stepNumber === 0 && requireFirstTool
                        ? "required"
                        : "auto",
                  };
                },
                experimental_repairToolCall: async ({ toolCall }) => {
                  const matched = findMatchingMcpToolName(
                    toolCall.toolName,
                    availableToolNames,
                  );
                  if (!matched || matched === toolCall.toolName) {
                    return null;
                  }
                  return {
                    ...toolCall,
                    toolName: matched,
                  };
                },
              }
            : {}),
          maxOutputTokens: tools
            ? Math.max(maxOutputTokens, MAX_SUMMARY_OUTPUT_TOKENS)
            : maxOutputTokens,
          abortSignal: signal,
        });

        for await (const part of result.fullStream) {
          if (signal.aborted) {
            return;
          }

          if (part.type === "text-delta" && part.text.length > 0) {
            if (ttftMs === null) {
              ttftMs = Math.max(0, Math.round(performance.now() - startedAt));
            }
            hasOutput = true;
            if (part.text.trim()) hasMeaningfulOutput = true;
            emit({ event: "model_delta", data: { modelId, delta: part.text } });
          } else if (part.type === "error") {
            throw part.error instanceof Error
              ? part.error
              : new Error(formatErrorMessage(part.error));
          } else if (part.type === "finish") {
            usage = {
              inputTokens: part.totalUsage.inputTokens ?? 0,
              outputTokens: part.totalUsage.outputTokens ?? 0,
            };
          }
        }
        break;
      } catch (attemptError) {
        if (
          attempt < maxAttempts &&
          !signal.aborted &&
          !hasOutput &&
          isRetryableStreamError(attemptError)
        ) {
          if (!(await waitAbortable(350, signal))) {
            return;
          }
          continue;
        }
        throw attemptError;
      }
    }

    if (signal.aborted) {
      return;
    }

    if (!hasMeaningfulOutput) {
      throw new Error(`Model "${modelId}" produced an empty response.`);
    }

    const totalMs = Math.max(0, Math.round(performance.now() - startedAt));
    emit({
      event: "model_done",
      data: {
        modelId,
        ttftMs: ttftMs ?? totalMs,
        totalMs,
        usage,
      },
    });
  } catch (error) {
    if (!signal.aborted) {
      emit({
        event: "model_error",
        data: {
          modelId,
          error: sanitizeProviderError(error, formatErrorMessage(error)),
        },
      });
    }
  }
}
