import type {
  GeneratedImageRecord,
  GenerateImageRequest,
  ImageListResponse,
  ImageTemplateCategory,
  ImageTemplatesResponse,
} from "@satyaki/types";
import { api, API_URL, unwrapApiError } from "../client";

export async function postImageGenerateStream(params: {
  body: GenerateImageRequest;
  signal?: AbortSignal;
}) {
  try {
    const response = await api.api.images.generate.post(params.body, {
      fetch: { signal: params.signal },
    });
    if (!response.data || !(Symbol.asyncIterator in response.data)) {
      throw new Error("Image generation stream returned no data.");
    }
    return response.data;
  } catch (error) {
    throw unwrapApiError(error, "Image generation failed.");
  }
}

export async function getImagesList(params?: {
  limit?: number;
  offset?: number;
  signal?: AbortSignal;
}): Promise<ImageListResponse> {
  try {
    const response = await api.api.images.get({
      query: {
        limit: params?.limit,
        offset: params?.offset,
      },
      fetch: { signal: params?.signal },
    });
    return response.data as ImageListResponse;
  } catch (error) {
    throw unwrapApiError(error, "Failed to load generated image history.");
  }
}

export async function getImageRecord(
  id: string,
  signal?: AbortSignal,
): Promise<GeneratedImageRecord> {
  try {
    const response = await api.api.images({ id }).get({
      fetch: { signal },
    });
    return response.data as GeneratedImageRecord;
  } catch (error) {
    throw unwrapApiError(error, "Failed to load generated image.");
  }
}

export async function deleteGeneratedImage(id: string): Promise<{ deleted: boolean; id: string }> {
  try {
    const response = await api.api.images({ id }).delete();
    return response.data as { deleted: boolean; id: string };
  } catch (error) {
    throw unwrapApiError(error, "Failed to delete generated image.");
  }
}

export async function getImageTemplates(params?: {
  category?: ImageTemplateCategory | null;
  signal?: AbortSignal;
}): Promise<ImageTemplatesResponse> {
  try {
    const response = await api.api.images.templates.get({
      query: params?.category ? { category: params.category } : {},
      fetch: { signal: params?.signal },
    });
    return response.data as ImageTemplatesResponse;
  } catch (error) {
    throw unwrapApiError(error, "Failed to load image templates.");
  }
}

export function getImageDownloadUrl(id: string): string {
  return `${API_URL}/api/images/${encodeURIComponent(id)}/download`;
}
