import type { GeneratedImageRecord } from "@satyaki/types";
import { index, jsonb, pgTable, text, bigint } from "drizzle-orm/pg-core";

export const generatedImages = pgTable(
  "generated_images",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    record: jsonb("record").$type<GeneratedImageRecord>().notNull(),
  },
  (table) => [index("generated_images_owner_created_idx").on(table.ownerId, table.createdAt)],
);
