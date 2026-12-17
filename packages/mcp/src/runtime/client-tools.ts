import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { McpToolInfo } from "@satyaki/types";
import { withTimeoutSignal } from "../core/http.js";
import { publicMcpToolName } from "./naming.js";

const MAX_TOOL_PAGES = 10;
const MAX_TOOLS_PER_CONNECTOR = 250;

export async function discoverConnectorTools(params: {
  client: Client;
  slug: string;
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<McpToolInfo[]> {
  const { client, slug, timeoutMs, signal } = params;
  const usedNames = new Set<string>();
  const discovered: McpToolInfo[] = [];

  let cursor: string | undefined;
  for (let page = 0; page < MAX_TOOL_PAGES; page++) {
    const response = await withTimeoutSignal(timeoutMs, signal, (pageSignal) =>
      client.listTools(cursor ? { cursor } : undefined, { signal: pageSignal }),
    );
    for (const tool of response.tools) {
      if (discovered.length >= MAX_TOOLS_PER_CONNECTOR) break;
      discovered.push({
        name: tool.name,
        publicName: publicMcpToolName(slug, tool.name, usedNames),
        ...(tool.annotations?.title ? { title: tool.annotations.title } : {}),
        ...(tool.description ? { description: tool.description } : {}),
        ...(tool.inputSchema
          ? { inputSchema: tool.inputSchema as Record<string, unknown> }
          : {}),
      });
    }
    cursor =
      typeof response.nextCursor === "string" && response.nextCursor.length > 0
        ? response.nextCursor
        : undefined;
    if (!cursor || discovered.length >= MAX_TOOLS_PER_CONNECTOR) break;
  }

  return discovered;
}

export async function invokeClientTool(params: {
  client: Client;
  toolName: string;
  args: Record<string, unknown>;
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<{ content: unknown; isError: boolean }> {
  const { client, toolName, args, timeoutMs, signal } = params;
  const result = await withTimeoutSignal(timeoutMs, signal, (callSignal) =>
    client.callTool({ name: toolName, arguments: args }, undefined, {
      signal: callSignal,
    }),
  );
  return {
    content:
      "structuredContent" in result && result.structuredContent !== undefined
        ? {
            content: "content" in result ? result.content : undefined,
            structuredContent: result.structuredContent,
          }
        : "content" in result
          ? result.content
          : result,
    isError: "isError" in result ? Boolean(result.isError) : false,
  };
}
