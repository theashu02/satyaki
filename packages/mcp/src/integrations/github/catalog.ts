import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const GITHUB_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  providerId: "github",
  name: "GitHub (Official)",
  description:
    "Search repositories, pull requests, issues, and code via Official GitHub MCP.",
  category: "engineering",
  defaultTransport: "http",
  defaultUrl: "https://api.githubcopilot.com/mcp/",
  supportedAuthModes: ["token", "oauth"],
  docsUrl: "https://github.com/github/github-mcp-server",
};

export const GITHUB_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "github-pat",
    label: "GitHub Remote MCP (Personal Access Token)",
    description:
      "Official GitHub remote MCP endpoint authenticated with a GitHub PAT.",
    transport: "http",
    authMode: "token",
    url: "https://api.githubcopilot.com/mcp/",
    tokenPlaceholder: "github_pat_... or ghp_...",
    tokenHelp: "Create a fine-grained PAT in GitHub Settings -> Developer settings.",
  },
  {
    id: "github-oauth",
    label: "GitHub Remote MCP (OAuth)",
    description: "Official GitHub remote MCP endpoint with OAuth 2.1.",
    transport: "http",
    authMode: "oauth",
    url: "https://api.githubcopilot.com/mcp/",
  },
];
