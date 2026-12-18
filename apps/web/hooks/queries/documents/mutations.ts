"use client";

import { useMutation } from "@tanstack/react-query";
import {
  uploadDocumentAttachment,
  type UploadDocumentAttachmentResponse,
} from "@/lib/api";

export function useUploadDocumentAttachmentMutation() {
  return useMutation<
    UploadDocumentAttachmentResponse,
    Error,
    Parameters<typeof uploadDocumentAttachment>[0]
  >({
    mutationFn: (vars) => uploadDocumentAttachment(vars),
  });
}
