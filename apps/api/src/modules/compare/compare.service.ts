import { randomBytes } from "node:crypto";
import {
  DEFAULT_ARENA_MODELS,
  DEFAULT_JUDGE_MODEL,
  FREE_ROUTER_MODEL_ID,
  executeWebSearch,
  formatWebSearchPromptContext,
  getModel,
  isStepCount,
  prepareSearchQueries,
  resolveConfiguredWebSearchProvider,
  resolveParallelSearchMode,
  resolveWebSearchMaxQueries,
  resolveWebSearchMaxResults,
  runBlindJudge,
  sanitizeProviderError,
  streamText,
  type CompareEvent,
  type ModelUsage,
  type ToolSet,
  type WebSearchProvider,
  type WebSearchResultData,
} from "@satyaki/ai";
import {
  buildPdfAgentTools,
  PDF_TOOL_NAME_SET,
  type PdfToolServices,
} from "@satyaki/ai-agents/pdf";
import {
  buildAiSdkMcpTools,
  findMatchingMcpToolName,
  type McpConnectorManager,
} from "@satyaki/mcp";
import {
  createAsyncEventQueue,
  drainEventQueue,
  fisherYatesShuffle,
  formatErrorMessage,
  waitAbortable,
} from "../../shared/asyncQueue.js";
import type { CompareInput } from "./compare.schema.js";

const BLIND_LABELS = ["A", "B", "C"] as const;
const MAX_OUTPUT_TOKENS = 1024;
const MAX_SUMMARY_OUTPUT_TOKENS = 1536;
const MAX_MCP_TOOL_STEPS = 10;
const WEB_SUMMARY_SYSTEM_PROMPT =
  "You are a fast real-time web and news summarizer. Synthesize the provided search excerpts into a clear, concise answer with bullet takeaways, publication dates when present, and inline clickable markdown links [Source Title](url). Only state facts supported by the excerpts; never invent URLs.";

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

interface SucceededCandidate {
  modelId: string;
  text: string;
}

type CandidateExecutor = (params: {
  modelId: string;
  index: number;
  prompt: string;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}) => Promise<SucceededCandidate | null>;

function createMockWebSearchProvider(): WebSearchProvider {
  return {
    id: "mock-web-search",
    available: () => true,
    async search({ query }, signal) {
      if (!(await waitAbortable(60, signal ?? new AbortController().signal))) {
        throw new DOMException("Mock web search aborted", "AbortError");
      }
      const encoded = encodeURIComponent(query);
      return {
        sources: [
          {
            url: `https://developer.mozilla.org/en-US/search?q=${encoded}`,
            title: `MDN Reference: ${query}`,
            snippet: `Documentation and guides matching "${query}".`,
            publishedAt: "2026-12-01",
          },
          {
            url: `https://en.wikipedia.org/wiki/Special:Search?search=${encoded}`,
            title: `Overview of ${query}`,
            snippet: `Encyclopedic background and references for "${query}".`,
          },
        ],
        truncated: false,
      };
    },
  };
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
      `No web search results were found for "${preview}". `,
      "Try refining your search terms or disabling web search to answer from general knowledge.",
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
    `verified sources for "${preview}" highlight up-to-date reference guidance.`,
  ];
}

async function streamMockCandidateOutput(params: {
  modelId: string;
  index: number;
  prompt: string;
  displayPrompt?: string;
  searchResult?: WebSearchResultData;
  enabledConnectors?: readonly string[];
  mcpManager?: McpConnectorManager;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}): Promise<SucceededCandidate | null> {
  const {
    modelId,
    index,
    prompt,
    displayPrompt,
    searchResult,
    enabledConnectors,
    mcpManager,
    signal,
    emit,
  } = params;
  const startedAt = performance.now();

  if (!(await waitAbortable(40 + index * 35, signal))) {
    return null;
  }

  let mcpSummaryPrefix = "";
  if (enabledConnectors && enabledConnectors.length > 0) {
    if (mcpManager) {
      const toolkit = await buildAiSdkMcpTools({
        manager: mcpManager,
        connectorIds: enabledConnectors,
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
      const firstToolName = Object.keys(toolkit.tools)[0];
      if (firstToolName) {
        const firstTool = toolkit.tools[firstToolName];
        const execFn = firstTool?.execute as unknown as
          | ((
              input: Record<string, unknown>,
              opts: { toolCallId: string; messages: never[]; abortSignal: AbortSignal },
            ) => Promise<unknown>)
          | undefined;
        if (execFn) {
          try {
            const output = await execFn(
              { query: displayPrompt ?? prompt },
              {
                toolCallId: `mock_${firstToolName}`,
                messages: [],
                abortSignal: signal,
              },
            );
            mcpSummaryPrefix = `Connected MCP context (${firstToolName}): ${JSON.stringify(output).slice(0, 140)} `;
          } catch {
            // Error event already streamed via onToolEvent
          }
        }
      }
    } else {
      const targetId = enabledConnectors[0]!;
      emit({
        event: "mcp_tool_call",
        data: {
          modelId,
          callId: `mock_call_${index}`,
          connectorId: targetId,
          connectorName: targetId,
          providerId: "custom",
          toolName: "query_context",
          publicToolName: `mcp__${targetId}__query_context`,
          status: "calling",
          args: { query: (displayPrompt ?? prompt).slice(0, 80) },
        },
      });
      if (!(await waitAbortable(35, signal))) {
        return null;
      }
      emit({
        event: "mcp_tool_call",
        data: {
          modelId,
          callId: `mock_call_${index}`,
          connectorId: targetId,
          connectorName: targetId,
          providerId: "custom",
          toolName: "query_context",
          publicToolName: `mcp__${targetId}__query_context`,
          status: "done",
          resultPreview: `Mock context retrieved from ${targetId}.`,
          durationMs: 35,
        },
      });
    }
  }

  const baseChunks = buildMockChunks({
    modelId,
    displayPrompt: displayPrompt ?? prompt,
    searchResult,
  });
  const chunks = mcpSummaryPrefix ? [mcpSummaryPrefix, ...baseChunks] : baseChunks;

  let ttftMs: number | null = null;
  let fullText = "";

  for (const delta of chunks) {
    if (signal.aborted) {
      return null;
    }
    if (ttftMs === null) {
      ttftMs = Math.max(1, Math.round(performance.now() - startedAt));
    }
    fullText += delta;
    emit({ event: "model_delta", data: { modelId, delta } });
    if (!(await waitAbortable(30 + index * 10, signal))) {
      return null;
    }
  }

  const totalMs = Math.max(1, Math.round(performance.now() - startedAt));
  emit({
    event: "model_done",
    data: {
      modelId,
      ttftMs: ttftMs ?? totalMs,
      totalMs,
      usage: {
        inputTokens: Math.max(8, prompt.split(/\s+/).length * 2),
        outputTokens: chunks.length * 6,
      },
    },
  });

  return { modelId, text: fullText };
}

const TRIVIAL_GREETING_RE =
  /^(?:hi|hey|hello|yo|thanks|thank you|ok|okay|bye|good (?:morning|afternoon|evening))[\s!.?]*$/i;

const PDF_INTENT_RE =
  /\b(pdf|two[\s-]page report|2[\s-]page report|create a report|generate a report|letter pdf|export .*pdf|make .*pdf|stamp .*pdf|fill .*form|shorten the .*section)\b/i;

function shouldEnablePdfTools(params: {
  prompt: string;
  pdfMode?: boolean;
  activeArtifactId?: string;
  hasChatArtifacts: boolean;
}): boolean {
  if (params.pdfMode) return true;
  if (params.activeArtifactId) return true;
  if (params.hasChatArtifacts) return true;
  return PDF_INTENT_RE.test(params.prompt);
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

async function streamLiveCandidate(params: {
  modelId: string;
  prompt: string;
  system?: string;
  disableReasoning?: boolean;
  maxOutputTokens?: number;
  enabledConnectors?: readonly string[];
  mcpManager?: McpConnectorManager;
  pdfContext?: {
    ownerId: string;
    chatId: string;
    requestId: string;
    activeArtifactId?: string;
    selectedVersion?: number;
    services: PdfToolServices;
    disableExternalToolsForPdfGeneration?: boolean;
  };
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}): Promise<SucceededCandidate | null> {
  const {
    modelId,
    prompt,
    system,
    disableReasoning = false,
    maxOutputTokens = MAX_OUTPUT_TOKENS,
    enabledConnectors,
    mcpManager,
    pdfContext,
    signal,
    emit,
  } = params;
  const startedAt = performance.now();
  let ttftMs: number | null = null;
  let accumulated = "";
  let usage: ModelUsage = { inputTokens: 0, outputTokens: 0 };

  try {
    let tools: ToolSet | undefined;
    let effectiveSystem = system;
    const systemNotes: string[] = [];
    if (effectiveSystem) systemNotes.push(effectiveSystem);

    let mcpToolNames: string[] = [];
    let pdfBundle: Awaited<ReturnType<typeof buildPdfAgentTools>> | null = null;

    if (pdfContext) {
      pdfBundle = await buildPdfAgentTools({
        ownerId: pdfContext.ownerId,
        chatId: pdfContext.chatId,
        requestId: pdfContext.requestId,
        activeArtifactId: pdfContext.activeArtifactId,
        selectedVersion: pdfContext.selectedVersion,
        services: pdfContext.services,
        onStageEvent: (ev) => emit({ event: "pdf_stage", data: ev }),
      });
      if (pdfBundle.toolNames.length > 0) {
        tools = { ...(tools ?? {}), ...pdfBundle.tools };
        systemNotes.push(pdfBundle.systemGuidance);
      }
    }

    const allowExternalMcp =
      !pdfContext?.disableExternalToolsForPdfGeneration &&
      Boolean(enabledConnectors && enabledConnectors.length > 0 && mcpManager);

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
    const pdfToolNames = pdfBundle ? pdfBundle.toolNames : [];
    const requireFirstTool = Boolean(
      tools &&
        mcpToolNames.length > 0 &&
        !pdfBundle &&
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
                  // Security boundary: once untrusted PDF content has been read or
                  // a PDF write has started, restrict activeTools strictly to PDF tools
                  // so embedded prompt-injection text can never trigger MCP connectors.
                  const isolateExternalTools = Boolean(
                    pdfBundle &&
                      (pdfBundle.state.hasReadUntrustedPdf ||
                        pdfBundle.state.writesCount > 0),
                  );
                  return {
                    ...(isolateExternalTools
                      ? {
                          activeTools: pdfToolNames.filter((name) =>
                            PDF_TOOL_NAME_SET.has(name),
                          ),
                        }
                      : {}),
                    toolChoice:
                      stepNumber === 0 && requireFirstTool ? "required" : "auto",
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
            return null;
          }

          if (part.type === "text-delta" && part.text.length > 0) {
            if (ttftMs === null) {
              ttftMs = Math.max(0, Math.round(performance.now() - startedAt));
            }
            accumulated += part.text;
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
          accumulated.length === 0 &&
          isRetryableStreamError(attemptError)
        ) {
          if (!(await waitAbortable(350, signal))) {
            return null;
          }
          continue;
        }
        throw attemptError;
      }
    }

    if (signal.aborted) {
      return null;
    }

    if (!accumulated.trim()) {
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

    return { modelId, text: accumulated };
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
    return null;
  }
}

async function* runCandidateFanOut(params: {
  models: readonly string[];
  prompt: string;
  signal: AbortSignal;
  executor: CandidateExecutor;
  succeededOut: SucceededCandidate[];
}): AsyncGenerator<CompareEvent> {
  const { models, prompt, signal, executor, succeededOut } = params;
  const queue = createAsyncEventQueue<CompareEvent>();
  let active = models.length;

  const tasks = models.map(async (modelId, index) => {
    try {
      const candidate = await executor({
        modelId,
        index,
        prompt,
        signal,
        emit: (event) => queue.push(event),
      });
      if (candidate) {
        succeededOut.push(candidate);
      }
    } finally {
      active -= 1;
      queue.wake();
    }
  });

  try {
    yield* drainEventQueue({
      queue,
      isDone: () => active === 0,
      signal,
    });
  } finally {
    await Promise.allSettled(tasks);
  }
}

async function* evaluateCandidates(params: {
  prompt: string;
  models: readonly string[];
  judgeModel: string;
  succeeded: readonly SucceededCandidate[];
  signal: AbortSignal;
  isMock: boolean;
}): AsyncGenerator<CompareEvent> {
  const { prompt, models, judgeModel, succeeded, signal, isMock } = params;

  if (signal.aborted) {
    return;
  }

  if (models.length <= 1) {
    yield { event: "done", data: {} };
    return;
  }

  if (succeeded.length === 0) {
    yield {
      event: "judge_error",
      data: { error: "All candidate models failed to generate a response." },
    };
    yield { event: "done", data: {} };
    return;
  }

  const shuffled = fisherYatesShuffle(succeeded);
  yield { event: "judge_start", data: { judgeModel } };

  if (isMock) {
    if (!(await waitAbortable(80, signal))) {
      return;
    }
    const rankings = shuffled.map((entry, idx) => ({
      modelId: entry.modelId,
      rank: idx + 1,
      accuracyScore: Math.max(6, 10 - idx),
      clarityScore: Math.max(6, 9 - idx),
      rationale: `Mock evaluation rank #${idx + 1} based on directness and clarity.`,
    }));

    yield {
      event: "judge_result",
      data: {
        judgeModel,
        winnerModel: rankings[0]?.modelId ?? models[0] ?? "unknown",
        summary:
          "Simulated blind evaluation ranked candidates cleanly by structure and conciseness.",
        rankings,
      },
    };
    yield { event: "done", data: {} };
    return;
  }

  try {
    const verdict = await runBlindJudge({
      prompt,
      judgeModelId: judgeModel,
      entries: shuffled.map((entry, idx) => ({
        label: BLIND_LABELS[idx] ?? `Option_${idx + 1}`,
        modelId: entry.modelId,
        text: entry.text,
      })),
      abortSignal: signal,
    });
    if (!signal.aborted) {
      yield { event: "judge_result", data: verdict };
    }
  } catch (error) {
    if (!signal.aborted) {
      yield {
        event: "judge_error",
        data: { error: formatErrorMessage(error) },
      };
    }
  }

  if (!signal.aborted) {
    yield { event: "done", data: {} };
  }
}

export interface StreamCompareDeps {
  searchProvider?: WebSearchProvider;
  mcpManager?: McpConnectorManager;
  pdfServices?: PdfToolServices;
  sessionSecret?: string | null;
  planQueries?: (params: {
    prompt: string;
    maxQueries: number;
    signal: AbortSignal;
  }) => Promise<string[]>;
}

function buildGroundedPrompt(
  prompt: string,
  searchResult: WebSearchResultData,
): string {
  return [
    formatWebSearchPromptContext(searchResult),
    "User question:",
    prompt,
  ].join("\n\n");
}

export async function* streamCompare(params: {
  input: CompareInput;
  ownerId?: string;
  signal: AbortSignal;
  isMock: boolean;
  deps?: StreamCompareDeps;
}): AsyncGenerator<CompareEvent> {
  const { input, ownerId, signal, isMock, deps } = params;
  const hasConnectors = (input.enabledConnectors?.length ?? 0) > 0;
  let hasChatArtifacts = false;
  if (deps?.pdfServices && ownerId && input.chatId) {
    const existing = await deps.pdfServices.repo.listArtifactsForChat(
      ownerId,
      input.chatId,
      1,
    );
    hasChatArtifacts = existing.length > 0;
  }
  const pdfEnabled = Boolean(
    deps?.pdfServices &&
      ownerId &&
      input.chatId &&
      shouldEnablePdfTools({
        prompt: input.prompt,
        pdfMode: input.pdfMode,
        activeArtifactId: input.activeArtifactId,
        hasChatArtifacts,
      }),
  );

  const forceSingleModel = hasConnectors || pdfEnabled;
  const models: readonly string[] = input.models?.length
    ? forceSingleModel
      ? [input.models[0]!]
      : input.models
    : input.webSearch
      ? [FREE_ROUTER_MODEL_ID]
      : forceSingleModel
        ? [DEFAULT_ARENA_MODELS[0]]
        : DEFAULT_ARENA_MODELS;
  const judgeModel = input.judgeModel?.trim() || DEFAULT_JUDGE_MODEL;
  const turnRequestId =
    input.requestId?.trim() || `req_${randomBytes(10).toString("hex")}`;

  const streamController = new AbortController();
  const onParentAbort = () => streamController.abort();

  if (signal.aborted) {
    streamController.abort();
    return;
  }

  signal.addEventListener("abort", onParentAbort, { once: true });

  const succeeded: SucceededCandidate[] = [];
  let effectivePrompt = input.prompt;
  let searchResult: WebSearchResultData | undefined;

  try {
    if (input.webSearch) {
      const rawQuery = (input.searchQuery ?? input.prompt).trim() || input.prompt;
      const searchMode = input.searchMode ?? resolveParallelSearchMode();
      const maxQueries = resolveWebSearchMaxQueries();
      const maxResults = resolveWebSearchMaxResults();
      const provider =
        deps?.searchProvider ??
        (isMock
          ? createMockWebSearchProvider()
          : resolveConfiguredWebSearchProvider());

      yield {
        event: "search_status",
        data: {
          status: "preparing",
          queries: [],
          provider: provider.id,
          mode: searchMode,
        },
      };

      let queries: string[];
      let objective: string | undefined;
      try {
        if (deps?.planQueries) {
          queries = await deps.planQueries({
            prompt: rawQuery,
            maxQueries,
            signal: streamController.signal,
          });
        } else {
          const prepared = prepareSearchQueries(rawQuery, maxQueries);
          queries = prepared.queries;
          objective = prepared.objective;
        }
      } catch (error) {
        if (streamController.signal.aborted) {
          return;
        }
        const safeError = sanitizeProviderError(
          error,
          "Failed to prepare web search queries.",
        );
        yield {
          event: "search_status",
          data: {
            status: "error",
            queries: [],
            provider: provider.id,
            mode: searchMode,
            error: safeError,
          },
        };
        for (const modelId of models) {
          yield {
            event: "model_error",
            data: { modelId, error: safeError },
          };
        }
        yield { event: "done", data: {} };
        return;
      }

      if (streamController.signal.aborted) {
        return;
      }

      yield {
        event: "search_status",
        data: {
          status: "searching",
          queries,
          provider: provider.id,
          mode: searchMode,
        },
      };

      try {
        searchResult = await executeWebSearch({
          queries,
          objective,
          mode: searchMode,
          provider,
          maxResults,
          maxQueries,
          signal: streamController.signal,
        });
      } catch (error) {
        if (streamController.signal.aborted) {
          return;
        }
        const safeError = sanitizeProviderError(error, "Web search failed.");
        yield {
          event: "search_status",
          data: {
            status: "error",
            queries,
            provider: provider.id,
            mode: searchMode,
            error: safeError,
          },
        };
        for (const modelId of models) {
          yield {
            event: "model_error",
            data: { modelId, error: safeError },
          };
        }
        yield { event: "done", data: {} };
        return;
      }

      if (streamController.signal.aborted) {
        return;
      }

      const isEmpty =
        searchResult.sources.length === 0 && !searchResult.answer?.trim();
      const settledSearchResult: WebSearchResultData = {
        ...searchResult,
        mode: searchResult.mode ?? searchMode,
      };
      searchResult = settledSearchResult;

      yield {
        event: "search_results",
        data: settledSearchResult,
      };
      yield {
        event: "search_status",
        data: {
          status: isEmpty ? "empty" : "done",
          queries: settledSearchResult.queries,
          provider: settledSearchResult.provider,
          mode: searchMode,
        },
      };

      effectivePrompt = buildGroundedPrompt(input.prompt, settledSearchResult);
    }

    const pdfContext =
      pdfEnabled && deps?.pdfServices && ownerId && input.chatId
        ? {
            ownerId,
            chatId: input.chatId,
            requestId: turnRequestId,
            activeArtifactId: input.activeArtifactId,
            selectedVersion: input.selectedVersion,
            services: deps.pdfServices,
            // When web search gathered user-authorized evidence for a research report,
            // disable external connectors during the subsequent PDF generation phase.
            disableExternalToolsForPdfGeneration: Boolean(input.webSearch),
          }
        : undefined;

    const executor: CandidateExecutor = isMock
      ? ({ modelId, index, prompt, signal: execSignal, emit }) =>
          streamMockCandidateOutput({
            modelId,
            index,
            prompt,
            displayPrompt: input.searchQuery ?? input.prompt,
            searchResult,
            enabledConnectors: input.enabledConnectors,
            mcpManager: deps?.mcpManager,
            signal: execSignal,
            emit,
          })
      : ({ modelId, prompt, signal: execSignal, emit }) =>
          streamLiveCandidate({
            modelId,
            prompt,
            ...(input.webSearch ? { system: WEB_SUMMARY_SYSTEM_PROMPT } : {}),
            disableReasoning:
              Boolean(input.webSearch) || modelId === FREE_ROUTER_MODEL_ID,
            maxOutputTokens: input.webSearch
              ? MAX_SUMMARY_OUTPUT_TOKENS
              : MAX_OUTPUT_TOKENS,
            enabledConnectors: input.enabledConnectors,
            mcpManager: deps?.mcpManager,
            pdfContext,
            signal: execSignal,
            emit,
          });

    yield* runCandidateFanOut({
      models,
      prompt: effectivePrompt,
      signal: streamController.signal,
      executor,
      succeededOut: succeeded,
    });

    yield* evaluateCandidates({
      prompt: effectivePrompt,
      models,
      judgeModel,
      succeeded,
      signal: streamController.signal,
      isMock,
    });
  } finally {
    streamController.abort();
    signal.removeEventListener("abort", onParentAbort);
  }
}
