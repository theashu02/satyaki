import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const SLACK_DEFAULT_SCOPES: readonly string[] = [
  "channels:read",
  "channels:history",
  "groups:read",
  "groups:history",
  "im:read",
  "im:history",
  "mpim:read",
  "mpim:history",
  "users:read",
  "search:read.public",
  "search:read.private",
  "search:read.files",
  "chat:write",
  "reactions:read",
  "reactions:write",
  "files:read",
  "canvases:read",
];

export const SLACK_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  providerId: "slack",
  name: "Slack (Official)",
  description:
    "Search messages, channels, threads, and canvases via Official Slack MCP.",
  category: "communication",
  defaultTransport: "http",
  defaultUrl: "https://mcp.slack.com/mcp",
  supportedAuthModes: ["oauth", "token"],
  docsUrl: "https://docs.slack.dev/ai/mcp-server",
};

export const SLACK_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "slack-oauth",
    label: "Slack Official MCP (OAuth)",
    description:
      "Official Slack Streamable HTTP MCP endpoint with OAuth 2.1 (requires a Slack App Client ID & Secret).",
    transport: "http",
    authMode: "oauth",
    url: "https://mcp.slack.com/mcp",
    requiresOAuthClientCredentials: true,
    defaultOAuthScopes: [...SLACK_DEFAULT_SCOPES],
    oauthSetupHelp:
      "Enable MCP server access on your Slack App (api.slack.com/apps), add matching User Token Scopes, and register the Redirect URL below under OAuth & Permissions.",
  },
  {
    id: "slack-token",
    label: "Slack OAuth User/Bot Token",
    description: "Connect to Official Slack MCP with an existing xoxp- or xoxb- token.",
    transport: "http",
    authMode: "token",
    url: "https://mcp.slack.com/mcp",
    tokenPlaceholder: "xoxp-... or xoxb-...",
    tokenHelp: "Requires Slack MCP-enabled app user or bot OAuth token.",
  },
];
