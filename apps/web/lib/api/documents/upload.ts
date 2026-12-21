import { api, unwrapApiError } from "../client";
import type { UploadDocumentAttachmentResponse } from "./types";

export async function uploadDocumentAttachment(params: {
  chatId?: string;
  file: File;
  signal?: AbortSignal;
}): Promise<UploadDocumentAttachmentResponse> {
  try {
    const response = await api.api.artifacts.pdf.upload.post(
      {
        file: params.file,
        ...(params.chatId ? { chatId: params.chatId } : {}),
      },
      {
        fetch: { signal: params.signal },
      },
    );

    if (
      response.error ||
      !response.data ||
      typeof response.data !== "object" ||
      !("attachmentId" in response.data)
    ) {
      throw unwrapApiError(response.error, "File upload failed");
    }

    return response.data as UploadDocumentAttachmentResponse;
  } catch (error) {
    throw unwrapApiError(error, "File upload failed");
  }
}
