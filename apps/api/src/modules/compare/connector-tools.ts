import { buildAiSdkMcpTools, type McpToolAccess } from "@satyaki/mcp";
import type { CompareEvent } from "@satyaki/types";

export async function resolveConnectorTools({
  manager,
  connectorIds,
  prompt,
  modelId,
  signal,
  emit,
}: {
  manager: McpToolAccess;
  connectorIds: readonly string[];
  prompt?: string;
  modelId: string;
  signal: AbortSignal;
  emit: (event: CompareEvent) => void;
}) {
  const toolkit = await buildAiSdkMcpTools({
    manager,
    connectorIds,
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
  return toolkit;
}
