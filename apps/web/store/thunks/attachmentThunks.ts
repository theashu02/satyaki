import type { GeminiAttachment, GeminiMessage } from "@/common/types";
import { createEntityId } from "@/common/utils/async";
import { addAttachments, removeAttachment } from "../slices/composerSlice";
import type { AppThunk } from "./shared";

export const revokeMessageAttachmentsThunk =
  (messages: GeminiMessage[]): AppThunk =>
  (_dispatch, _getState, runtime) => {
    runtime.revokeMessageAttachmentUrls(messages);
  };

export const addAttachmentsThunk =
  (files: FileList | File[]): AppThunk =>
  (dispatch, _getState, runtime) => {
    const created: GeminiAttachment[] = Array.from(files).map((file) => {
      const previewUrl = file.type.startsWith("image/")
        ? runtime.trackObjectUrl(URL.createObjectURL(file))
        : undefined;
      return {
        id: createEntityId("att"),
        name: file.name,
        size: file.size,
        mimeType: file.type || "application/octet-stream",
        previewUrl,
      };
    });
    dispatch(addAttachments(created));
  };

export const removeAttachmentThunk =
  (id: string): AppThunk =>
  (dispatch, getState, runtime) => {
    const target = getState().composer.attachments.find(
      (item) => item.id === id,
    );
    runtime.revokeObjectUrl(target?.previewUrl);
    dispatch(removeAttachment(id));
  };
