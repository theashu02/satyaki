import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const ASHBY_DEFAULT_SCOPES: readonly string[] = [
  "openid",
  "mcp",
  "offline_access",
];

export const ASHBY_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  providerId: "ashby",
  name: "Ashby",
  description:
    "Search candidates, inspect interview schedules and feedback, review job pipelines, and update recruiting records via Ashby MCP.",
  category: "productivity",
  defaultTransport: "http",
  defaultUrl: "https://mcp.ashbyhq.com/mcp/v1",
  supportedAuthModes: ["oauth"],
  docsUrl: "https://docs.ashbyhq.com/ashby-mcp-server-beta",
};

export const ASHBY_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "ashby-oauth",
    label: "Ashby MCP (OAuth)",
    description:
      "Official Ashby Streamable HTTP MCP server with individual OAuth 2.1 (PKCE S256 & Dynamic Client Registration). Inherits your Ashby permissions.",
    transport: "http",
    authMode: "oauth",
    url: "https://mcp.ashbyhq.com/mcp/v1",
    defaultOAuthScopes: [...ASHBY_DEFAULT_SCOPES],
    oauthSetupHelp:
      "An Ashby Organization Admin must first enable MCP Server under Admin > Organization Setup > Opt-In Features before you can authorize.",
  },
];
