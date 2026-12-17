import { DATABASE_CATALOG_ITEM } from "../../catalog/database.js";
import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const POSTGRES_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  ...DATABASE_CATALOG_ITEM,
  docsUrl:
    "https://github.com/modelcontextprotocol/servers/tree/main/src/postgres",
};

export const POSTGRES_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "postgres-mcp",
    label: "PostgreSQL (MCP Server)",
    description:
      "Inspect PostgreSQL schemas and execute read-only SQL queries via MCP.",
    transport: "stdio",
    authMode: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-postgres", "${DATABASE_URI}"],
    envKeys: [
      {
        key: "DATABASE_URI",
        label: "PostgreSQL Connection URI",
        placeholder: "postgresql://user:password@localhost:5432/dbname",
        required: true,
        secret: true,
      },
    ],
  },
];
