"use client";

import { useCallback, useEffect, useRef } from "react";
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
  const uploadsRef = useRef(new Map<string, AbortController>());

  useEffect(() => {
    const uploads = uploadsRef.current;
    let previousAttachments = store.getState().composer.attachments;
    const unsubscribe = store.subscribe(() => {
      const attachments = store.getState().composer.attachments;
      if (attachments === previousAttachments) return;
      previousAttachments = attachments;
      if (uploads.size === 0) return;

      const attachmentIds = new Set(
        attachments.map((attachment) => attachment.id),
      );
      for (const [id, controller] of uploads) {
        if (!attachmentIds.has(id)) {
          controller.abort();
          uploads.delete(id);
        }
      }
    });

    return () => {
      unsubscribe();
      for (const [id, controller] of uploads) {
        controller.abort();
        const attachment = store
          .getState()
          .composer.attachments.find((item) => item.id === id);
        if (attachment?.documentUploadStage !== "uploading") continue;
        // Attachments can survive route changes in the workspace store. Do not
        // leave an aborted upload permanently disabling the next composer.
        dispatch(
          updateAttachment({
            id,
            patch: {
              documentUploadStage: "error",
              documentUploadError: "File upload cancelled.",
            },
          }),
        );
      }
      uploads.clear();
    };
  }, [dispatch, store]);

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
        dispatch(addAttachmentsThunk(otherFiles));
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

          const controller = new AbortController();
          uploadsRef.current.set(attId, controller);
          void uploadDocumentAttachmentAsync({
            chatId: targetChatId,
            file,
            signal: controller.signal,
          })
            .then((res) => {
              if (controller.signal.aborted) return;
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
              if (controller.signal.aborted) return;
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
            })
            .finally(() => {
              uploadsRef.current.delete(attId);
            });
        }
      }
    },
    [dispatch, isImageMode, onNotice, store, uploadDocumentAttachmentAsync],
  );
}
