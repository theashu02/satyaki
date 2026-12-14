"use client";

import { useQuery } from "@tanstack/react-query";
import {
  getDocumentPdfMetadata,
  getDocumentPdfSource,
  type DocumentPdfMetadataResponse,
} from "@/lib/api";
import { queryKeys } from "../keys";

export function useDocumentPdfQuery(params: {
  documentId: string | null;
  chatId?: string | null;
  enabled?: boolean;
}) {
  const { documentId, chatId, enabled = true } = params;

  return useQuery<DocumentPdfMetadataResponse, Error>({
    queryKey: queryKeys.documents.detail(documentId ?? ""),
    queryFn: ({ signal }) =>
      getDocumentPdfMetadata(documentId!, {
        chatId: chatId ?? undefined,
        limit: 50,
        signal,
      }),
    enabled: Boolean(documentId) && enabled,
    staleTime: 15_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useDocumentLatexSourceQuery(params: {
  documentId: string | null;
  version: number | null;
  chatId?: string | null;
  enabled?: boolean;
}) {
  const { documentId, version, chatId, enabled = true } = params;
  const hasValidVersion = typeof version === "number" && version >= 1;

  return useQuery<string, Error>({
    queryKey: queryKeys.documents.source(
      documentId ?? "",
      hasValidVersion ? version : 0,
    ),
    queryFn: ({ signal }) =>
      getDocumentPdfSource(documentId!, version!, {
        chatId: chatId ?? undefined,
        signal,
      }),
    enabled: Boolean(documentId) && hasValidVersion && enabled,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}
