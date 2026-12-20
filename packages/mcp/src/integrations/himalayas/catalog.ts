import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const HIMALAYAS_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  providerId: "himalayas",
  name: "Himalayas",
  description:
    "Search remote jobs, research companies, check salary benchmarks, and view remote work statistics via Himalayas MCP.",
  category: "data",
  defaultTransport: "http",
  defaultUrl: "https://mcp.himalayas.app/mcp",
  supportedAuthModes: ["headers", "oauth"],
  docsUrl: "https://himalayas.app/docs/remote-jobs-mcp",
};

export const HIMALAYAS_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "himalayas-public",
    label: "Himalayas Remote Jobs (Public)",
    description:
      "Stateless Streamable HTTP MCP server. No API key required for public job search, company research, salary benchmarks, and market stats.",
    transport: "http",
    authMode: "headers",
    url: "https://mcp.himalayas.app/mcp",
  },
  {
    id: "himalayas-oauth",
    label: "Himalayas Remote Jobs (OAuth)",
    description:
      "Sign in with OAuth 2.1 (PKCE S256) to unlock personal profile, application tracker, talent search, and employer tools.",
    transport: "http",
    authMode: "oauth",
    url: "https://mcp.himalayas.app/mcp",
  },
];
