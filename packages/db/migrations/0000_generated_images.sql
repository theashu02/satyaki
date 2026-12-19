CREATE TABLE IF NOT EXISTS "generated_images" (
  "id" text PRIMARY KEY NOT NULL,
  "owner_id" text NOT NULL,
  "created_at" bigint NOT NULL,
  "record" jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "generated_images_owner_created_idx"
  ON "generated_images" ("owner_id", "created_at");
