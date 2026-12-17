import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const CUSTOM_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  providerId: "custom",
  name: "Custom MCP",
  description:
    "Connect any Streamable HTTP / SSE MCP server or allowlisted local stdio server.",
  category: "custom",
  defaultTransport: "http",
  supportedAuthModes: ["oauth", "token", "headers", "stdio"],
};

export const CUSTOM_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "custom-http",
    label: "Custom Streamable HTTP MCP",
    description: "Remote or local HTTP/HTTPS MCP server URL.",
    transport: "http",
    authMode: "headers",
    url: "https://example.com/mcp",
  },
  {
    id: "custom-stdio",
    label: "Custom Stdio MCP",
    description:
      "Local MCP package launched via an allowlisted runtime (npx, uvx, node, bun).",
    transport: "stdio",
    authMode: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-everything"],
  },
];
