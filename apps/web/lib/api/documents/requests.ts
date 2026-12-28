import { API_URL, api, requestApiData, unwrapApiError } from "../client";
import type { DocumentPdfMetadataResponse } from "./types";

export async function getDocumentPdfMetadata(
  documentId: string,
  options?: {
    chatId?: string;
    beforeVersion?: number;
    limit?: number;
    signal?: AbortSignal;
  },
): Promise<DocumentPdfMetadataResponse> {
  const data = await requestApiData(
    () =>
      api.api.artifacts.pdf({ documentId }).get({
        query: {
          ...(options?.chatId ? { chatId: options.chatId } : {}),
          ...(options?.beforeVersion !== undefined
            ? { beforeVersion: String(options.beforeVersion) }
            : {}),
          ...(options?.limit !== undefined ? { limit: String(options.limit) } : {}),
        },
        fetch: { signal: options?.signal },
      }),
    "Failed to load PDF document metadata",
  );
  if (typeof data !== "object" || !("document" in data)) {
    throw new Error("Failed to load PDF document metadata");
  }
  return data as DocumentPdfMetadataResponse;
}

export async function getDocumentPdfSource(
  documentId: string,
  version: number,
  options?: { chatId?: string; signal?: AbortSignal },
): Promise<string> {
  try {
    const response = await api.api.artifacts
      .pdf({ documentId })
      .versions({ version: String(version) })
      .source.get({
        query: options?.chatId ? { chatId: options.chatId } : {},
        fetch: { signal: options?.signal },
      });
    if (response.error) throw unwrapApiError(response.error, "Failed to load LaTeX source");
    return response.data ?? "";
  } catch (error) {
    throw unwrapApiError(error, "Failed to load LaTeX source");
  }
}

export function getDocumentPdfFileUrl(
  documentId: string,
  version: number,
  options?: { download?: boolean; chatId?: string },
): string {
  const base = `${API_URL}/api/artifacts/pdf/${encodeURIComponent(documentId)}/versions/${version}/file`;
  const params = new URLSearchParams();
  if (options?.download) params.set("download", "1");
  if (options?.chatId) params.set("chatId", options.chatId);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}
