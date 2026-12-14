"use client";

import { useCallback } from "react";
import { createEntityId } from "@/common/utils/async";
import { classifyDocumentUploadFile } from "@/hooks/chat/attachments";
import { useUploadDocumentAttachmentMutation } from "@/hooks/queries/documents";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import {
  addAttachments,
  setPendingPdfChatId,
  updateAttachment,
} from "@/store/slices/composerSlice";
import { addAttachmentsThunk } from "@/store/thunks";

export function useComposerFileUpload(params: {
  isImageMode: boolean;
  onNotice: (message: string) => void;
}) {
  const { isImageMode, onNotice } = params;
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const { mutateAsync: uploadDocumentAttachmentAsync } =
    useUploadDocumentAttachmentMutation();

  return useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      const docFiles: Array<{ file: File; kind: "pdf" | "csv" | "json" }> = [];
      const otherFiles: File[] = [];

      for (const file of list) {
        const docKind = !isImageMode ? classifyDocumentUploadFile(file) : null;
        if (docKind) {
          docFiles.push({ file, kind: docKind });
        } else {
          otherFiles.push(file);
        }
      }

      if (otherFiles.length > 0) {
        const dt = new DataTransfer();
        for (const f of otherFiles) dt.items.add(f);
        dispatch(addAttachmentsThunk(dt.files));
      }

      if (docFiles.length > 0) {
        let targetChatId =
          store.getState().workspaceUi.activeConversationId ??
          store.getState().composer.pendingPdfChatId;
        if (!targetChatId) {
          targetChatId = createEntityId("conv");
          dispatch(setPendingPdfChatId(targetChatId));
        }

        for (const { file, kind } of docFiles) {
          const attId = createEntityId("docatt");
          const fallbackMime =
            kind === "pdf"
              ? "application/pdf"
              : kind === "csv"
                ? "text/csv"
                : "application/json";
          dispatch(
            addAttachments([
              {
                id: attId,
                name: file.name,
                size: file.size,
                mimeType: file.type || fallbackMime,
                documentAttachmentKind: kind,
                documentUploadStage: "uploading",
              },
            ]),
          );

          void uploadDocumentAttachmentAsync({
            chatId: targetChatId,
            file,
          })
            .then((res) => {
              dispatch(
                updateAttachment({
                  id: attId,
                  patch: {
                    documentAttachmentId: res.attachmentId,
                    documentAttachmentKind: res.kind,
                    documentUploadStage: "ready",
                  },
                }),
              );
            })
            .catch((err) => {
              const message =
                err instanceof Error ? err.message : "File upload failed.";
              dispatch(
                updateAttachment({
                  id: attId,
                  patch: {
                    documentUploadStage: "error",
                    documentUploadError: message,
                  },
                }),
              );
              onNotice(message);
            });
        }
      }
    },
    [dispatch, isImageMode, onNotice, store, uploadDocumentAttachmentAsync],
  );
}
