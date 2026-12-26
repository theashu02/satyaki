import { buildAiSdkMcpTools, type McpToolAccess } from "@satyaki/mcp";
import type { McpToolCallEvent } from "@satyaki/types";

export async function resolveConnectorTools({
  manager,
  connectorIds,
  prompt,
  modelId,
  signal,
  onToolCallEvent,
}: {
  manager: McpToolAccess;
  connectorIds: readonly string[];
  prompt?: string;
  modelId: string;
  signal: AbortSignal;
  onToolCallEvent?: (event: McpToolCallEvent & { modelId: string }) => void;
}) {
  const toolkit = await buildAiSdkMcpTools({
    manager,
    connectorIds,
    prompt,
    signal,
    onToolEvent: (ev) => onToolCallEvent?.({ modelId, ...ev }),
  });

  for (const connErr of toolkit.connectionErrors) {
    onToolCallEvent?.({
      modelId,
      callId: `conn_err_${connErr.connectorId}`,
      connectorId: connErr.connectorId,
      connectorName: connErr.connectorName,
      providerId: connErr.providerId,
      toolName: "connect",
      publicToolName: "connect",
      status: "error",
      error: connErr.error,
    });
  }

  return toolkit;
}
