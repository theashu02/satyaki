import type { GeneratedImageRecord, ImageListResponse } from "@satyaki/types";

export interface ImageCatalogStore {
  list(ownerId: string, params?: { limit?: number; offset?: number }): Promise<ImageListResponse>;
  get(ownerId: string, id: string): Promise<GeneratedImageRecord | null>;
  upsert(ownerId: string, record: GeneratedImageRecord): Promise<void>;
  remove(ownerId: string, id: string): Promise<GeneratedImageRecord | null>;
  close?(): Promise<void> | void;
}

export function imageListPage(params?: { limit?: number; offset?: number }) {
  return {
    limit: Math.min(100, Math.max(1, Math.trunc(params?.limit ?? 40))),
    offset: Math.max(0, Math.trunc(params?.offset ?? 0)),
  };
}
