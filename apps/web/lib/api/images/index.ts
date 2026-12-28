import type {
  GeneratedImageRecord,
  ImageListResponse,
  ImageTemplateCategory,
  ImageTemplatesResponse,
} from "@satyaki/types";
import { API_URL, api, requestApiData } from "../client";

export function getImagesList(params?: {
  limit?: number;
  offset?: number;
  signal?: AbortSignal;
}): Promise<ImageListResponse> {
  return requestApiData(
    () =>
      api.api.images.get({
        query: { limit: params?.limit, offset: params?.offset },
        fetch: { signal: params?.signal },
      }),
    "Failed to load generated image history.",
  ) as Promise<ImageListResponse>;
}

export function getImageRecord(id: string, signal?: AbortSignal): Promise<GeneratedImageRecord> {
  return requestApiData(
    () => api.api.images({ id }).get({ fetch: { signal } }),
    "Failed to load generated image.",
  ) as Promise<GeneratedImageRecord>;
}

export function deleteGeneratedImage(id: string): Promise<{ deleted: boolean; id: string }> {
  return requestApiData(
    () => api.api.images({ id }).delete(),
    "Failed to delete generated image.",
  ) as Promise<{ deleted: boolean; id: string }>;
}

export function getImageTemplates(params?: {
  category?: ImageTemplateCategory | null;
  signal?: AbortSignal;
}): Promise<ImageTemplatesResponse> {
  return requestApiData(
    () =>
      api.api.images.templates.get({
        query: params?.category ? { category: params.category } : {},
        fetch: { signal: params?.signal },
      }),
    "Failed to load image templates.",
  ) as Promise<ImageTemplatesResponse>;
}

export function getImageDownloadUrl(id: string): string {
  return `${API_URL}/api/images/${encodeURIComponent(id)}/download`;
}
