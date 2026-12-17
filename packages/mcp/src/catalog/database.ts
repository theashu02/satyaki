import type { McpConnectorCatalogItem } from "@satyaki/types";

export const DATABASE_CATALOG_ITEM: Omit<
  McpConnectorCatalogItem,
  "presets" | "docsUrl"
> = {
  providerId: "database",
  name: "Database",
  description:
    "Connect MongoDB, PostgreSQL, or SQL databases via official stdio MCP servers.",
  category: "data",
  defaultTransport: "stdio",
  supportedAuthModes: ["stdio"],
};
