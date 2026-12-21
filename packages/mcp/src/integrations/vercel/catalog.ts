import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const VERCEL_DEFAULT_SCOPES: readonly string[] = [
  "openid",
  "offline_access",
];

export const VERCEL_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  providerId: "vercel",
  name: "Vercel",
  description:
    "Search Vercel docs, manage teams, projects, and deployments, analyze runtime logs and errors, and query Web Analytics via Vercel MCP.",
  category: "engineering",
  defaultTransport: "http",
  defaultUrl: "https://mcp.vercel.com",
  supportedAuthModes: ["oauth"],
  docsUrl: "https://vercel.com/docs/agent-resources/vercel-mcp",
};

export const VERCEL_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "vercel-oauth",
    label: "Vercel MCP (OAuth)",
    description:
      "Official Vercel Streamable HTTP MCP server with OAuth 2.1 (PKCE S256 & CIMD / DCR). Scoped to the Vercel teams you approve.",
    transport: "http",
    authMode: "oauth",
    url: "https://mcp.vercel.com",
    defaultOAuthScopes: [...VERCEL_DEFAULT_SCOPES],
    oauthSetupHelp:
      "Uses Client ID Metadata Documents (CIMD) automatically when API_PUBLIC_URL (HTTPS) or MCP_OAUTH_CLIENT_METADATA_URL is set, or configure MCP_VERCEL_OAUTH_CLIENT_ID / MCP_VERCEL_OAUTH_CLIENT_SECRET for an approved Vercel OAuth app. Project-specific URLs (mcp.vercel.com/<team>/<project>) are deprecated; pass team and project to tools instead.",
  },
];
