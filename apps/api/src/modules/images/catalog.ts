import { createImageCatalogFromEnv, type ImageCatalogStore } from "@satyaki/db/images";
import type { GeneratedImageRecord } from "@satyaki/types";

export type { ImageCatalogStore } from "@satyaki/db/images";

export function createMemoryImageCatalog(maxPerOwner = 500): ImageCatalogStore {
  const records = new Map<string, Map<string, GeneratedImageRecord>>();

  return {
    async list(ownerId, params) {
      const limit = Math.min(100, Math.max(1, Math.trunc(params?.limit ?? 40)));
      const offset = Math.max(0, Math.trunc(params?.offset ?? 0));
      const owned = records.get(ownerId);
      if (!owned || owned.size === 0) {
        return { items: [], total: 0, limit, offset };
      }
      const ordered = [...owned.values()].sort(
        (a, b) =>
          b.createdAt - a.createdAt || (b.id < a.id ? -1 : b.id > a.id ? 1 : 0),
      );
      return {
        items: ordered.slice(offset, offset + limit),
        total: ordered.length,
        limit,
        offset,
      };
    },
    async get(ownerId, id) {
      return records.get(ownerId)?.get(id) ?? null;
    },
    async upsert(ownerId, record) {
      let owned = records.get(ownerId);
      if (!owned) {
        owned = new Map();
        records.set(ownerId, owned);
      }
      if (owned.has(record.id)) {
        owned.delete(record.id);
      } else if (owned.size >= maxPerOwner) {
        const oldestId = owned.keys().next().value;
        if (oldestId !== undefined) owned.delete(oldestId);
      }
      owned.set(record.id, record);
    },
    async remove(ownerId, id) {
      const owned = records.get(ownerId);
      if (!owned) return null;
      const record = owned.get(id) ?? null;
      owned.delete(id);
      if (owned.size === 0) {
        records.delete(ownerId);
      }
      return record;
    },
  };
}

let defaultCatalog: ImageCatalogStore | null = null;

export function getDefaultImageCatalog(): ImageCatalogStore {
  if (!defaultCatalog) defaultCatalog = createImageCatalogFromEnv();
  return defaultCatalog;
}

/**
 * Defers opening the default SQLite catalog until first actual read/write so
 * importing routes or running tests with injected catalogs has zero I/O side effects.
 */
export function createLazyDefaultImageCatalog(): ImageCatalogStore {
  return {
    list: (ownerId, params) => getDefaultImageCatalog().list(ownerId, params),
    get: (ownerId, id) => getDefaultImageCatalog().get(ownerId, id),
    upsert: (ownerId, record) => getDefaultImageCatalog().upsert(ownerId, record),
    remove: (ownerId, id) => getDefaultImageCatalog().remove(ownerId, id),
    close: () => closeDefaultImageCatalog(),
  };
}

export async function closeDefaultImageCatalog(): Promise<void> {
  await defaultCatalog?.close?.();
  defaultCatalog = null;
}
