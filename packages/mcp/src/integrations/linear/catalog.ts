import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const LINEAR_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  providerId: "linear",
  name: "Linear",
  description:
    "Query issues, cycles, projects, and comments through Official Linear MCP.",
  category: "engineering",
  defaultTransport: "http",
  defaultUrl: "https://mcp.linear.app/mcp",
  supportedAuthModes: ["oauth", "token"],
  docsUrl: "https://linear.app/docs/mcp",
};

export const LINEAR_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "linear-oauth",
    label: "Linear Cloud MCP (OAuth)",
    description: "Official Linear Streamable HTTP MCP with OAuth 2.1.",
    transport: "http",
    authMode: "oauth",
    url: "https://mcp.linear.app/mcp",
  },
  {
    id: "linear-token",
    label: "Linear API Key (Bearer)",
    description: "Connect directly to Linear MCP using a personal API key.",
    transport: "http",
    authMode: "token",
    url: "https://mcp.linear.app/mcp",
    tokenPlaceholder: "lin_api_...",
    tokenHelp: "Created in Linear Settings -> Security & access -> Personal API keys.",
  },
];
