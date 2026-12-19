import type { EmitCompareEvent } from "./event-stream.js";
import type { McpToolAccess } from "@satyaki/mcp";
import { resolveConnectorTools } from "./connector-tools.js";
import {
  FIRECRAWL_DEVELOPER_PROVIDER_ID,
  FIRECRAWL_RESEARCH_PROVIDER_ID,
  type WebSearchResultData,
} from "@satyaki/ai";
import { waitAbortable } from "../../common/async/wait-abortable.js";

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
      searchResult.provider === FIRECRAWL_RESEARCH_PROVIDER_ID
        ? `No matching research papers were found for "${preview}". `
        : searchResult.provider === FIRECRAWL_DEVELOPER_PROVIDER_ID
          ? `No matching developer documentation was found for "${preview}". `
        : searchResult.provider === "firecrawl"
          ? `No readable content could be scraped for "${preview}". `
          : `No web search results were found for "${preview}". `,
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
    searchResult.provider === FIRECRAWL_RESEARCH_PROVIDER_ID
      ? `recent research papers on "${preview}" highlight key architectural optimizations and empirical benchmarks.`
      : searchResult.provider === FIRECRAWL_DEVELOPER_PROVIDER_ID
        ? `developer documentation for "${preview}" provides implementation guidance and examples.`
        : searchResult.provider === "firecrawl"
          ? `the scraped page content for "${preview}" provides live website details.`
          : `verified sources for "${preview}" highlight up-to-date reference guidance.`,
  ];
}

export async function streamMockCandidateOutput(params: {
  modelId: string;
  prompt: string;
  displayPrompt?: string;
  searchResult?: WebSearchResultData;
  enabledConnectors?: readonly string[];
  mcpManager?: McpToolAccess;
  signal: AbortSignal;
  emit: EmitCompareEvent;
}): Promise<void> {
  const {
    modelId,
    prompt,
    displayPrompt,
    searchResult,
    enabledConnectors,
    mcpManager,
    signal,
    emit,
  } = params;
  const startedAt = performance.now();

  if (!(await waitAbortable(40, signal))) {
    return;
  }

  let mcpSummaryPrefix = "";
  if (enabledConnectors && enabledConnectors.length > 0) {
    if (mcpManager) {
      const toolkit = await resolveConnectorTools({
        manager: mcpManager,
        connectorIds: enabledConnectors,
        modelId,
        signal,
        emit,
      });
      const firstToolName = Object.keys(toolkit.tools)[0];
      if (firstToolName) {
        const execFn = toolkit.tools[firstToolName]?.execute;
        if (execFn) {
          try {
            const output = await execFn(
              { query: displayPrompt ?? prompt },
              {
                toolCallId: `mock_${firstToolName}`,
                messages: [],
                context: undefined,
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
      await emit({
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
      await emit({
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
  const chunks = mcpSummaryPrefix
    ? [mcpSummaryPrefix, ...baseChunks]
    : baseChunks;

  let ttftMs: number | null = null;

  for (const delta of chunks) {
    if (signal.aborted) {
      return;
    }
    if (ttftMs === null) {
      ttftMs = Math.max(1, Math.round(performance.now() - startedAt));
    }
    await emit({ event: "model_delta", data: { modelId, delta } });
    if (!(await waitAbortable(30, signal))) {
      return;
    }
  }

  const totalMs = Math.max(1, Math.round(performance.now() - startedAt));
  await emit({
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
