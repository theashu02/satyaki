import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const FIGMA_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  providerId: "figma",
  name: "Figma (Official)",
  description:
    "Inspect frames, design tokens, Dev Mode context, and Code Connect via Official Figma MCP.",
  category: "design",
  defaultTransport: "http",
  defaultUrl: "https://mcp.figma.com/mcp",
  supportedAuthModes: ["oauth", "headers", "token"],
  docsUrl: "https://help.figma.com/hc/en-us/articles/32132100833559",
};

export const FIGMA_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "figma-oauth",
    label: "Figma Remote MCP (OAuth)",
    description: "Official hosted Figma MCP server with OAuth 2.1.",
    transport: "http",
    authMode: "oauth",
    url: "https://mcp.figma.com/mcp",
  },
  {
    id: "figma-desktop",
    label: "Figma Desktop Local MCP",
    description: "Connect to the local Figma Desktop Dev Mode server (127.0.0.1:3845).",
    transport: "http",
    authMode: "headers",
    url: "http://127.0.0.1:3845/mcp",
  },
  {
    id: "figma-token",
    label: "Figma Remote MCP (Bearer Token)",
    description: "Connect to Figma Remote MCP with a Bearer token or X-Figma-Token.",
    transport: "http",
    authMode: "token",
    url: "https://mcp.figma.com/mcp",
    tokenPlaceholder: "figd_...",
  },
];
