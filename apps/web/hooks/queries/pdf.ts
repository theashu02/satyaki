"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PdfJobPublicStatus, PdfJobState } from "@satyaki/types";
import {
  getChatPdfArtifacts,
  getPdfArtifactMetadata,
  getPdfJobStatus,
  uploadPdfArtifact,
  type UploadPdfArtifactResponse,
} from "@/lib/api";
import { queryKeys } from "./keys";

export function isTerminalPdfJobState(
  state: PdfJobState | undefined | null,
): boolean {
  return state === "ready" || state === "failed";
}

export function usePdfJobQuery(params: {
  jobId: string | null;
  chatId?: string | null;
  enabled?: boolean;
  onSettled?: (status: PdfJobPublicStatus) => void;
}) {
  const { jobId, chatId, enabled = true, onSettled } = params;
  const queryClient = useQueryClient();
  const settledRef = useRef<string | null>(null);
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;

  const query = useQuery({
    queryKey: queryKeys.pdf.job(jobId ?? ""),
    queryFn: ({ signal }) => getPdfJobStatus(jobId!, signal),
    enabled: Boolean(jobId) && enabled,
    staleTime: 0,
    gcTime: 5 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchInterval: (q) => {
      if (!enabled) return false;
      const state = q.state.data?.state;
      if (isTerminalPdfJobState(state)) return false;
      return 1_200;
    },
  });

  useEffect(() => {
    const data = query.data;
    if (!data || !isTerminalPdfJobState(data.state)) return;
    const key = `${data.jobId}:${data.state}:${data.version ?? ""}`;
    if (settledRef.current === key) return;
    settledRef.current = key;

    if (data.state === "ready") {
      if (data.artifactId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.pdf.artifact(data.artifactId),
        });
      }
      if (chatId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.pdf.chatArtifacts(chatId),
        });
      }
    }
    onSettledRef.current?.(data);
  }, [chatId, query.data, queryClient]);

  return query;
}

export function usePdfArtifactQuery(params: {
  artifactId: string | null;
  chatId?: string | null;
  enabled?: boolean;
}) {
  const { artifactId, chatId, enabled = true } = params;
  return useQuery({
    queryKey: queryKeys.pdf.artifact(artifactId ?? ""),
    queryFn: ({ signal }) =>
      getPdfArtifactMetadata(artifactId!, {
        chatId: chatId ?? undefined,
        limit: 30,
        signal,
      }),
    enabled: Boolean(artifactId) && enabled,
    staleTime: 15_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useChatPdfArtifactsQuery(chatId: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.pdf.chatArtifacts(chatId ?? ""),
    queryFn: ({ signal }) => getChatPdfArtifacts(chatId!, signal),
    enabled: Boolean(chatId) && enabled,
    staleTime: 15_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useUploadPdfMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    UploadPdfArtifactResponse,
    Error,
    { chatId: string; file: File; title?: string; requestId?: string }
  >({
    mutationFn: (vars) => uploadPdfArtifact(vars),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.pdf.chatArtifacts(vars.chatId),
      });
    },
  });
}
