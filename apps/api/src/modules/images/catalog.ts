import { createImageCatalogFromEnv, type ImageCatalogStore } from "@satyaki/db/images";
import type { GeneratedImageRecord } from "@satyaki/types";

export type { ImageCatalogStore } from "@satyaki/db/images";

export function createMemoryImageCatalog(): ImageCatalogStore {
  const records = new Map<string, Map<string, GeneratedImageRecord>>();
  const forOwner = (ownerId: string) => {
    let owned = records.get(ownerId);
    if (!owned) {
      owned = new Map();
      records.set(ownerId, owned);
    }
    return owned;
  };

  return {
    async list(ownerId, params) {
      const limit = Math.min(100, Math.max(1, Math.trunc(params?.limit ?? 40)));
      const offset = Math.max(0, Math.trunc(params?.offset ?? 0));
      const ordered = [...forOwner(ownerId).values()].sort(
        (a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id),
      );
      return { items: ordered.slice(offset, offset + limit), total: ordered.length, limit, offset };
    },
    async get(ownerId, id) {
      return forOwner(ownerId).get(id) ?? null;
    },
    async upsert(ownerId, record) {
      forOwner(ownerId).set(record.id, record);
    },
    async remove(ownerId, id) {
      const owned = forOwner(ownerId);
      const record = owned.get(id) ?? null;
      owned.delete(id);
      return record;
    },
  };
}

let defaultCatalog: ImageCatalogStore | null = null;

export function getDefaultImageCatalog(): ImageCatalogStore {
  if (!defaultCatalog) defaultCatalog = createImageCatalogFromEnv();
  return defaultCatalog;
}

export async function closeDefaultImageCatalog(): Promise<void> {
  await defaultCatalog?.close?.();
  defaultCatalog = null;
}
