import type { PdfCompileError } from "@satyaki/types";
import { API_URL, api, unwrapApiError } from "../client";
import {
  DocumentCompileFailedError,
  type DocumentPdfMetadataResponse,
  type ManualCompileSuccessResponse,
} from "./types";

export async function getDocumentPdfMetadata(
  documentId: string,
  options?: {
    chatId?: string;
    beforeVersion?: number;
    limit?: number;
    signal?: AbortSignal;
  },
): Promise<DocumentPdfMetadataResponse> {
  const response = await api.api.artifacts.pdf({ documentId }).get({
    query: {
      ...(options?.chatId ? { chatId: options.chatId } : {}),
      ...(options?.beforeVersion !== undefined
        ? { beforeVersion: String(options.beforeVersion) }
        : {}),
      ...(options?.limit !== undefined ? { limit: String(options.limit) } : {}),
    },
    fetch: { signal: options?.signal },
  });
  if (
    response.error ||
    !response.data ||
    typeof response.data !== "object" ||
    !("document" in response.data)
  ) {
    throw unwrapApiError(
      response.error,
      "Failed to load PDF document metadata",
    );
  }
  return response.data as DocumentPdfMetadataResponse;
}

export async function getDocumentPdfSource(
  documentId: string,
  version: number,
  options?: { chatId?: string; signal?: AbortSignal },
): Promise<string> {
  const response = await api.api.artifacts
    .pdf({ documentId })
    .versions({ version: String(version) })
    .source.get({
      query: {
        ...(options?.chatId ? { chatId: options.chatId } : {}),
      },
      fetch: { signal: options?.signal },
    });
  if (response.error) {
    throw unwrapApiError(response.error, "Failed to load LaTeX source");
  }
  return typeof response.data === "string"
    ? response.data
    : String(response.data ?? "");
}

export async function compileManualDocumentTex(params: {
  documentId: string;
  sourceCode: string;
  promptSummary?: string;
  expectedVersion?: number;
  signal?: AbortSignal;
}): Promise<ManualCompileSuccessResponse> {
  try {
    const response = await api.api.artifacts
      .pdf({ documentId: params.documentId })
      ["compile-manual"].post(
        {
          sourceCode: params.sourceCode,
          ...(params.promptSummary
            ? { promptSummary: params.promptSummary }
            : {}),
          ...(params.expectedVersion !== undefined
            ? { expectedVersion: params.expectedVersion }
            : {}),
        },
        { fetch: { signal: params.signal } },
      );

    if (response.error || !response.data) {
      throw unwrapApiError(response.error, "Failed to compile LaTeX source");
    }

    const payload = response.data as
      | ManualCompileSuccessResponse
      | { ok: false; errors?: PdfCompileError[]; rawLogTail?: string };

    if (!payload.ok) {
      throw new DocumentCompileFailedError(
        payload.errors?.[0]?.message ?? "LaTeX compilation failed.",
        {
          status: 422,
          errors: payload.errors,
          rawLogTail: payload.rawLogTail,
        },
      );
    }

    return payload;
  } catch (error) {
    if (error instanceof DocumentCompileFailedError) {
      throw error;
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "value" in error &&
      typeof (error as { value?: unknown }).value === "object" &&
      (error as { value?: unknown }).value !== null
    ) {
      const val = (
        error as {
          status?: number;
          value: {
            ok?: boolean;
            error?: string;
            errors?: PdfCompileError[];
            rawLogTail?: string;
          };
        }
      ).value;
      const status = (error as { status?: number }).status ?? 422;
      if (Array.isArray(val.errors)) {
        throw new DocumentCompileFailedError(
          val.errors[0]?.message ?? val.error ?? "LaTeX compilation failed.",
          {
            status,
            errors: val.errors,
            rawLogTail: val.rawLogTail,
          },
        );
      }
      if (val.error) {
        throw new Error(val.error);
      }
    }
    throw unwrapApiError(error, "Failed to compile LaTeX source");
  }
}

export function getDocumentPdfFileUrl(
  documentId: string,
  version: number,
  options?: { download?: boolean; chatId?: string },
): string {
  const base = `${API_URL.replace(/\/$/, "")}/api/artifacts/pdf/${encodeURIComponent(documentId)}/versions/${version}/file`;
  const params = new URLSearchParams();
  if (options?.download) params.set("download", "1");
  if (options?.chatId) params.set("chatId", options.chatId);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}
