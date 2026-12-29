"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createEntityId, getConversationPath } from "@/common";
import {
  KNOWLEDGE_BASE_USER_ID,
  type MockKnowledgeBase,
} from "@/components/gemini/knowledge-base/constants";
import { addKnowledgeBase } from "@/components/gemini/knowledge-base/storage";
import { useUploadDocumentAttachmentMutation } from "@/hooks/queries";
import { prependConversation, setActiveConversationId, setActiveTool } from "@/store";
import { useAppDispatch } from "@/store/hooks";

const MOCK_CREATE_DELAY_MS = 350;

function isAllowedKnowledgeBaseFile(file: File): boolean {
  const lowerName = file.name.toLowerCase();
  const mime = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (lowerName.endsWith(".pdf") || lowerName.endsWith(".txt")) return true;
  if (!lowerName.includes(".") && (mime === "application/pdf" || mime === "text/plain")) {
    return true;
  }
  return false;
}

export function useKnowledgeBaseCreate() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { mutateAsync: uploadDocumentAttachmentAsync } = useUploadDocumentAttachmentMutation();

  const [name, setName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdKb, setCreatedKb] = useState<MockKnowledgeBase | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const submitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const conversationIdRef = useRef<string | null>(null);
  const uploadedFilesRef = useRef(new WeakSet<File>());

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        clearTimeout(submitTimerRef.current);
        submitTimerRef.current = null;
      }
    };
  }, []);

  const handleCreate = useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed || submitTimerRef.current !== null || createdKb !== null) return;

    setIsSubmitting(true);
    submitTimerRef.current = setTimeout(() => {
      submitTimerRef.current = null;
      const created = addKnowledgeBase({ name: trimmed });
      conversationIdRef.current = createEntityId("conv");
      setIsSubmitting(false);
      setCreatedKb(created);
    }, MOCK_CREATE_DELAY_MS);
  }, [createdKb, name]);

  const handleSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      handleCreate();
    },
    [handleCreate],
  );

  const handleSelectFiles = useCallback((incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    if (list.length === 0) return;

    const valid: File[] = [];
    const rejectedNames: string[] = [];

    for (const file of list) {
      if (isAllowedKnowledgeBaseFile(file)) {
        valid.push(file);
      } else {
        rejectedNames.push(file.name);
      }
    }

    if (rejectedNames.length > 0) {
      setUploadError(
        `Only PDF (.pdf) and TXT (.txt) files are allowed. Skipped: ${rejectedNames.join(", ")}.`,
      );
    } else {
      setUploadError(null);
    }

    if (valid.length > 0) {
      setSelectedFiles((prev) => {
        const seen = new Set(prev.map((f) => `${f.name}::${f.size}::${f.lastModified}`));
        const additions = valid.filter((f) => {
          const key = `${f.name}::${f.size}::${f.lastModified}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        return additions.length > 0 ? [...prev, ...additions] : prev;
      });
    }
  }, []);

  const handleRemoveFile = useCallback((index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
    setUploadError(null);
  }, []);

  const handleUpload = useCallback(async () => {
    if (!createdKb || selectedFiles.length === 0 || isUploading) return;

    const conversationId = conversationIdRef.current ?? createEntityId("conv");
    conversationIdRef.current = conversationId;

    setIsUploading(true);
    setUploadError(null);

    try {
      const pendingFiles = selectedFiles.filter((file) => !uploadedFilesRef.current.has(file));
      await Promise.all(
        pendingFiles.map(async (file) => {
          await uploadDocumentAttachmentAsync({
            chatId: conversationId,
            userId: KNOWLEDGE_BASE_USER_ID,
            file,
          });
          uploadedFilesRef.current.add(file);
        }),
      );

      dispatch(
        prependConversation({
          id: conversationId,
          title: createdKb.name,
          updatedAt: Date.now(),
          pinned: false,
          isTemporary: false,
          isKnowledgeBase: true,
          gemId: null,
          messages: [],
        }),
      );
      dispatch(setActiveTool(null));
      dispatch(setActiveConversationId(conversationId));
      router.push(getConversationPath(conversationId));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Failed to upload document.");
      setIsUploading(false);
    }
  }, [createdKb, dispatch, isUploading, router, selectedFiles, uploadDocumentAttachmentAsync]);

  return {
    name,
    setName,
    isSubmitting,
    canSubmit: name.trim().length > 0 && !isSubmitting && createdKb === null,
    handleCreate,
    handleSubmit,
    createdKb,
    selectedFiles,
    isUploading,
    uploadError,
    handleSelectFiles,
    handleRemoveFile,
    handleUpload,
  };
}
