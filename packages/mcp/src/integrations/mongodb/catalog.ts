import { DATABASE_CATALOG_ITEM } from "../../catalog/database.js";
import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";

export const MONGODB_CATALOG_ITEM: Omit<McpConnectorCatalogItem, "presets"> = {
  ...DATABASE_CATALOG_ITEM,
  docsUrl: "https://github.com/mongodb-js/mongodb-mcp-server",
};

export const MONGODB_PRESETS: readonly McpConnectorPresetOption[] = [
  {
    id: "mongodb-official",
    label: "MongoDB (Official MCP)",
    description:
      "Official mongodb-mcp-server over stdio in read-only mode by default.",
    transport: "stdio",
    authMode: "stdio",
    command: "npx",
    args: ["-y", "mongodb-mcp-server@latest", "--readOnly"],
    envKeys: [
      {
        key: "MDB_MCP_CONNECTION_STRING",
        label: "MongoDB Connection String",
        placeholder: "mongodb+srv://user:password@cluster.mongodb.net/db",
        required: true,
        secret: true,
      },
    ],
  },
];
