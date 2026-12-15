"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  compileManualDocumentTex,
  uploadDocumentAttachment,
  type ManualCompileSuccessResponse,
  type UploadDocumentAttachmentResponse,
} from "@/lib/api";
import { queryKeys } from "../keys";

export function useCompileManualTexMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    ManualCompileSuccessResponse,
    Error,
    {
      documentId: string;
      sourceCode: string;
      promptSummary?: string;
      expectedVersion?: number;
    }
  >({
    mutationFn: (vars) => compileManualDocumentTex(vars),
    onSuccess: (result, vars) => {
      queryClient.setQueryData(
        queryKeys.documents.source(result.documentId, result.version),
        vars.sourceCode,
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.documents.detail(result.documentId),
      });
    },
  });
}

export function useUploadDocumentAttachmentMutation() {
  return useMutation<
    UploadDocumentAttachmentResponse,
    Error,
    Parameters<typeof uploadDocumentAttachment>[0]
  >({
    mutationFn: (vars) => uploadDocumentAttachment(vars),
  });
}
