import { mapSettledWithConcurrency } from "../core/concurrency.js";
import { jsonSchema, tool, type ToolSet } from "ai";
import type {
  McpConnectionPublic,
  McpToolCallEvent,
  McpToolInfo,
} from "@satyaki/types";
import { scrubMcpSecret } from "../core/redact.js";
import { formatMcpToolOutput } from "../core/result.js";
import { normalizeMcpInputSchema } from "../core/schema.js";
import type { ResolvedMcpToolkit } from "../core/types.js";
import { getOutputCompactor } from "../registry.js";
import type { McpConnectorManager } from "./pool.js";
import {
  resolveAiSdkToolName,
  selectRelevantMcpTools,
} from "./tool-ranking.js";

interface ToolCandidateDescriptor {
  synced: McpConnectionPublic;
  mcpTool: McpToolInfo;
  safeName: string;
  description: string;
}

/**
 * Resolves active enabled MCP connectors concurrently and builds an AI SDK v7 ToolSet.
 */
export async function buildAiSdkMcpTools(params: {
  manager: McpConnectorManager;
  connectorIds: readonly string[];
  prompt?: string;
  maxTools?: number;
  maxConcurrentConnections?: number;
  signal?: AbortSignal;
  onToolEvent?: (event: McpToolCallEvent) => void;
}): Promise<ResolvedMcpToolkit> {
  const { manager, connectorIds, prompt, maxTools, signal, onToolEvent } =
    params;
  const uniqueIds = Array.from(
    new Set(connectorIds.map((id) => id.trim()).filter(Boolean)),
  );
  if (uniqueIds.length === 0) {
    return { tools: {}, connectors: [], connectionErrors: [] };
  }

  const allRecords = await manager.listConnectors();
  const byId = new Map(allRecords.map((item) => [item.id, item]));
  const targets = uniqueIds
    .map((id) => byId.get(id))
    .filter((item): item is McpConnectionPublic =>
      Boolean(item && item.enabled),
    );

  if (targets.length === 0) {
    return { tools: {}, connectors: [], connectionErrors: [] };
  }

  const settled = await mapSettledWithConcurrency(
    targets,
    params.maxConcurrentConnections ?? 4,
    async (connector) => {
      signal?.throwIfAborted();
      if (connector.status === "connected" && connector.tools.length > 0) {
        await manager.ensureConnected(connector.id, signal);
        return connector;
      }
      return manager.refreshConnector(connector.id, signal);
    },
  );

  const usedNames = new Set<string>();
  const connectors: McpConnectionPublic[] = [];
  const connectionErrors: ResolvedMcpToolkit["connectionErrors"] = [];

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i]!;
    const outcome = settled[i]!;
    if (outcome.status === "rejected") {
      connectionErrors.push({
        connectorId: target.id,
        connectorName: target.name,
        providerId: target.providerId,
        error: scrubMcpSecret(
          outcome.reason instanceof Error
            ? outcome.reason.message
            : "Failed to connect MCP server.",
        ),
      });
      continue;
    }
    connectors.push(outcome.value);
  }

  const rawNameCounts = new Map<string, number>();
  for (const synced of connectors) {
    for (const mcpTool of synced.tools) {
      const key = mcpTool.name.trim();
      rawNameCounts.set(key, (rawNameCounts.get(key) ?? 0) + 1);
    }
  }

  const candidates: Record<string, ToolCandidateDescriptor> = {};
  for (const synced of connectors) {
    for (const mcpTool of synced.tools) {
      const safeName = resolveAiSdkToolName({
        rawToolName: mcpTool.name,
        providerId: synced.providerId,
        connectorSlug: synced.slug,
        isRawNameColliding: (rawNameCounts.get(mcpTool.name.trim()) ?? 0) > 1,
        usedNames,
      });
      const description = mcpTool.description
        ? `[${synced.name}] ${mcpTool.description}`
        : `Call MCP tool '${mcpTool.name}' on ${synced.name}.`;

      candidates[safeName] = { synced, mcpTool, safeName, description };
    }
  }

  const selectedCandidates = selectRelevantMcpTools(
    candidates,
    prompt,
    maxTools,
  );
  const tools: ToolSet = {};

  for (const { synced, mcpTool, safeName, description } of Object.values(
    selectedCandidates,
  )) {
    const compactOutput = getOutputCompactor(
      synced.providerId,
      manager.registry,
    );
    tools[safeName] = tool({
      description,
      inputSchema: jsonSchema<Record<string, unknown>>(
        normalizeMcpInputSchema(mcpTool.inputSchema),
      ),
      execute: async (input: Record<string, unknown>, execOptions) => {
        const callId =
          execOptions.toolCallId || `call_${crypto.randomUUID().slice(0, 12)}`;
        const startedAt = Date.now();
        const event = {
          callId,
          connectorId: synced.id,
          connectorName: synced.name,
          providerId: synced.providerId,
          toolName: mcpTool.name,
          publicToolName: safeName,
          args: input,
        };
        onToolEvent?.({ ...event, status: "calling" });

        try {
          const raw = await manager.callTool(
            synced.id,
            mcpTool.name,
            input,
            execOptions.abortSignal ?? signal,
          );
          const durationMs = Date.now() - startedAt;
          const formatted = formatMcpToolOutput(raw.content, compactOutput);

          if (raw.isError) {
            throw new Error(
              formatted.preview ||
                `MCP tool '${mcpTool.name}' returned an error.`,
            );
          }

          onToolEvent?.({
            ...event,
            status: "done",
            resultPreview: formatted.preview,
            durationMs,
          });
          return formatted.modelOutput;
        } catch (error) {
          const durationMs = Date.now() - startedAt;
          const errMsg = scrubMcpSecret(
            error instanceof Error
              ? error.message
              : "MCP tool execution failed.",
          );
          onToolEvent?.({
            ...event,
            status: "error",
            error: errMsg,
            durationMs,
          });
          throw new Error(errMsg, { cause: error });
        }
      },
    });
  }

  return {
    tools,
    connectors,
    connectionErrors,
  };
}
