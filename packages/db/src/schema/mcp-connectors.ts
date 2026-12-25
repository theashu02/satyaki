import { index, jsonb, pgTable, text } from "drizzle-orm/pg-core";

export const mcpConnectors = pgTable(
  "mcp_connectors",
  {
    id: text("id").primaryKey(),
    providerId: text("provider_id").notNull(),
    updatedAt: text("updated_at").notNull(),
    record: jsonb("record").$type<Record<string, unknown>>().notNull(),
  },
  (table) => [
    index("mcp_connectors_provider_updated_idx").on(
      table.providerId,
      table.updatedAt,
    ),
  ],
);
