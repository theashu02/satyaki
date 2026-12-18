import { mapSettledWithConcurrency } from "../core/concurrency.js";
import { jsonSchema, tool } from "ai";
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

export type McpToolAccess = Pick<
  McpConnectorManager,
  | "getConnector"
  | "ensureConnected"
  | "refreshConnector"
  | "callTool"
  | "registry"
>;

/**
 * Resolves active enabled MCP connectors concurrently and builds an AI SDK v7 ToolSet.
 */
export async function buildAiSdkMcpTools(params: {
  manager: McpToolAccess;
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

  const settled = await mapSettledWithConcurrency(
    uniqueIds,
    params.maxConcurrentConnections ?? 4,
    async (id) => {
      signal?.throwIfAborted();
      const connector = await manager.getConnector(id);
      if (!connector?.enabled) return;
      try {
        if (connector.status === "connected" && connector.tools.length > 0) {
          await manager.ensureConnected(id, signal);
          return { connector };
        }
        return { connector: await manager.refreshConnector(id, signal) };
      } catch (error) {
        return {
          connectionError: {
            connectorId: id,
            connectorName: connector.name,
            providerId: connector.providerId,
            error: scrubMcpSecret(
              error instanceof Error
                ? error.message
                : "Failed to connect MCP server.",
            ),
          },
        };
      }
    },
  );

  signal?.throwIfAborted();
  const connectors: McpConnectionPublic[] = [];
  const connectionErrors: ResolvedMcpToolkit["connectionErrors"] = [];
  for (const outcome of settled) {
    if (outcome.status === "rejected") throw outcome.reason;
    if (outcome.value?.connector) connectors.push(outcome.value.connector);
    if (outcome.value?.connectionError)
      connectionErrors.push(outcome.value.connectionError);
  }

  const usedNames = new Set<string>();
  const rawNameCounts = new Map<string, number>();
  for (const synced of connectors) {
    for (const mcpTool of synced.tools) {
      const key = mcpTool.name.trim();
      rawNameCounts.set(key, (rawNameCounts.get(key) ?? 0) + 1);
    }
  }

  const candidates: Record<string, ToolCandidateDescriptor> =
    Object.create(null);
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
  const tools: ResolvedMcpToolkit["tools"] = Object.create(null);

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
