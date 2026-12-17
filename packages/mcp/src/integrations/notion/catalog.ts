import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const NOTION_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  providerId: "notion",
  name: "Notion",
  description:
    "Search pages, read databases, and create Notion docs via Official Notion MCP.",
  category: "productivity",
  defaultTransport: "http",
  defaultUrl: "https://mcp.notion.com/mcp",
  supportedAuthModes: ["oauth", "stdio", "token"],
  docsUrl: "https://developers.notion.com/docs/mcp",
};

export const NOTION_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "notion-oauth",
    label: "Notion Cloud MCP (OAuth)",
    description: "Official hosted Notion MCP server with OAuth 2.1.",
    transport: "http",
    authMode: "oauth",
    url: "https://mcp.notion.com/mcp",
  },
  {
    id: "notion-token-stdio",
    label: "Notion Integration Token (Stdio)",
    description:
      "Official @notionhq/notion-mcp-server using your Notion internal integration token.",
    transport: "stdio",
    authMode: "stdio",
    command: "npx",
    args: ["-y", "@notionhq/notion-mcp-server"],
    envKeys: [
      {
        key: "NOTION_TOKEN",
        label: "Notion Integration Token",
        placeholder: "ntn_...",
        required: true,
        secret: true,
      },
    ],
  },
];
