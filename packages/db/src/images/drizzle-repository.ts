import { and, count, desc, eq } from "drizzle-orm";
import type { DrizzleDatabase } from "../client.js";
import { generatedImages } from "../schema/generated-images.js";
import { imageListPage, type ImageCatalogStore } from "./repository.js";

export class DrizzleImageCatalog implements ImageCatalogStore {
  constructor(private readonly db: DrizzleDatabase) {}

  async list(ownerId: string, params?: { limit?: number; offset?: number }) {
    const { limit, offset } = imageListPage(params);
    const [rows, totals] = await Promise.all([
      this.db
        .select({ record: generatedImages.record })
        .from(generatedImages)
        .where(eq(generatedImages.ownerId, ownerId))
        .orderBy(desc(generatedImages.createdAt), desc(generatedImages.id))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ value: count() })
        .from(generatedImages)
        .where(eq(generatedImages.ownerId, ownerId)),
    ]);
    return { items: rows.map((row) => row.record), total: totals[0]?.value ?? 0, limit, offset };
  }

  async get(ownerId: string, id: string) {
    const rows = await this.db
      .select({ record: generatedImages.record })
      .from(generatedImages)
      .where(and(eq(generatedImages.ownerId, ownerId), eq(generatedImages.id, id)))
      .limit(1);
    return rows[0]?.record ?? null;
  }

  async upsert(ownerId: string, record: Parameters<ImageCatalogStore["upsert"]>[1]) {
    await this.db
      .insert(generatedImages)
      .values({ id: record.id, ownerId, createdAt: record.createdAt, record })
      .onConflictDoUpdate({
        target: generatedImages.id,
        set: { record, createdAt: record.createdAt },
        setWhere: eq(generatedImages.ownerId, ownerId),
      });
  }

  async remove(ownerId: string, id: string) {
    const rows = await this.db
      .delete(generatedImages)
      .where(and(eq(generatedImages.ownerId, ownerId), eq(generatedImages.id, id)))
      .returning({ record: generatedImages.record });
    return rows[0]?.record ?? null;
  }
}
