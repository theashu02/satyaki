import {
  buildAiSdkMcpTools,
  type McpConnectorManager,
} from "@satyaki/mcp";
import {
  type CompareEvent,
  type WebSearchProvider,
  type WebSearchResultData,
} from "@satyaki/ai";
import { waitAbortable } from "../../common/async/async-event-queue.js";

export function createMockWebSearchProvider(): WebSearchProvider {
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

export async function streamMockCandidateOutput(params: {
  modelId: string;
  prompt: string;
  displayPrompt?: string;
  searchResult?: WebSearchResultData;
  enabledConnectors?: readonly string[];
  mcpManager?: McpConnectorManager;
  latexPdfMockContext?: {
    documentId?: string;
    title?: string;
  };
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}): Promise<void> {
  const {
    modelId,
    prompt,
    displayPrompt,
    searchResult,
    enabledConnectors,
    mcpManager,
    latexPdfMockContext,
    signal,
    emit,
  } = params;
  const startedAt = performance.now();

  if (!(await waitAbortable(40, signal))) {
    return;
  }

  if (latexPdfMockContext) {
    const docId = latexPdfMockContext.documentId ?? "doc_mock_pdf_01";
    const title = latexPdfMockContext.title ?? "Generated PDF Document";
    for (const status of ["editing_latex", "compiling_pdf", "ready"] as const) {
      if (signal.aborted) return;
      emit({
        event: "document_status",
        data: {
          documentId: docId,
          artifactType: "pdf",
          status,
          ...(status === "ready" ? { version: 1, title, templateId: "executive-report" } : {}),
        },
      });
      if (!(await waitAbortable(15, signal))) return;
    }
    emit({
      event: "document_artifact",
      data: {
        documentId: docId,
        version: 1,
        title,
        templateId: "executive-report",
        type: "pdf",
        warnings: [],
      },
    });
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
          callId: "mock_call_0",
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
        return;
      }
      emit({
        event: "mcp_tool_call",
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

  for (const delta of chunks) {
    if (signal.aborted) {
      return;
    }
    if (ttftMs === null) {
      ttftMs = Math.max(1, Math.round(performance.now() - startedAt));
    }
    emit({ event: "model_delta", data: { modelId, delta } });
    if (!(await waitAbortable(30, signal))) {
      return;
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
}

