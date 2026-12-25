CREATE TABLE IF NOT EXISTS "mcp_connectors" (
  "id" text PRIMARY KEY NOT NULL,
  "provider_id" text NOT NULL,
  "updated_at" text NOT NULL,
  "record" jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS "mcp_connectors_provider_updated_idx"
  ON "mcp_connectors" ("provider_id", "updated_at");
