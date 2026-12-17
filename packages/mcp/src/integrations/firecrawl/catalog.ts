import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const FIRECRAWL_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  providerId: "firecrawl",
  name: "Firecrawl",
  description:
    "Search the web and scrape, map, crawl, or extract structured data from any website via Firecrawl MCP.",
  category: "data",
  defaultTransport: "http",
  defaultUrl: "https://mcp.firecrawl.dev/v2/mcp",
  supportedAuthModes: ["headers", "oauth", "token", "stdio"],
  docsUrl: "https://docs.firecrawl.dev/mcp-server",
};

export const FIRECRAWL_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "firecrawl-keyless",
    label: "Hosted Keyless (No API key)",
    description:
      "Official keyless Streamable HTTP server for firecrawl_search, firecrawl_scrape, and firecrawl_parse (IP rate-limited).",
    transport: "http",
    authMode: "headers",
    url: "https://mcp.firecrawl.dev/v2/mcp",
  },
  {
    id: "firecrawl-oauth",
    label: "Hosted OAuth (Sign in)",
    description:
      "Official Firecrawl hosted MCP endpoint with OAuth 2.1 browser sign-in for full tools and account quotas.",
    transport: "http",
    authMode: "oauth",
    url: "https://mcp.firecrawl.dev/v2/mcp-oauth",
  },
  {
    id: "firecrawl-token",
    label: "Hosted Bearer API Key",
    description:
      "Connect to https://mcp.firecrawl.dev/v2/mcp with your Firecrawl API key (Authorization: Bearer fc-...).",
    transport: "http",
    authMode: "token",
    url: "https://mcp.firecrawl.dev/v2/mcp",
    tokenPlaceholder: "fc-...",
    tokenHelp:
      "Full Firecrawl MCP toolset (scrape, search, map, crawl, extract) authenticated with a Bearer key.",
  },
  {
    id: "firecrawl-stdio",
    label: "Local npx server (stdio)",
    description:
      "Run firecrawl-mcp locally via npx with FIRECRAWL_API_KEY in the process environment.",
    transport: "stdio",
    authMode: "stdio",
    command: "npx",
    args: ["-y", "firecrawl-mcp"],
    envKeys: [
      {
        key: "FIRECRAWL_API_KEY",
        label: "Firecrawl API Key",
        placeholder: "fc-...",
        required: true,
        secret: true,
      },
    ],
  },
];
