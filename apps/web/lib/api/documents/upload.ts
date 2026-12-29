import { api, requestApiData } from "../client";
import type { UploadDocumentAttachmentResponse } from "./types";

export async function uploadDocumentAttachment(params: {
  chatId?: string;
  userId?: string;
  file: File;
  signal?: AbortSignal;
}): Promise<UploadDocumentAttachmentResponse> {
  const data = await requestApiData(
    () =>
      api.api.artifacts.doc.upload.post(
        {
          file: params.file,
          ...(params.chatId ? { chatId: params.chatId } : {}),
          ...(params.userId ? { userId: params.userId } : {}),
        },
        { fetch: { signal: params.signal } },
      ),
    "File upload failed",
  );
  if (typeof data !== "object" || !("attachmentId" in data)) {
    throw new Error("File upload failed");
  }
  return data as UploadDocumentAttachmentResponse;
}
