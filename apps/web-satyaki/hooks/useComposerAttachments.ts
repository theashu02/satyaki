"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isAllowedComposerFile, MAX_COMPOSER_FILE_BYTES, MAX_COMPOSER_FILES } from "@/lib/tools";

export interface ComposerAttachment {
  id: string;
  file: File;
  previewUrl: string | null;
}

export function useComposerAttachments({
  isImageMode,
  onNotice,
}: {
  isImageMode: boolean;
  onNotice: (message: string) => void;
}) {
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const attachmentsRef = useRef<ComposerAttachment[]>([]);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const appendFiles = useCallback(
    (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      const current = attachmentsRef.current;
      const remaining = MAX_COMPOSER_FILES - current.length;
      if (remaining <= 0) {
        onNotice(`You can attach up to ${MAX_COMPOSER_FILES} files.`);
        return;
      }

      const valid = incoming.filter(
        (file) => isAllowedComposerFile(file, isImageMode) && file.size <= MAX_COMPOSER_FILE_BYTES,
      );
      if (valid.length === 0) {
        onNotice(
          isImageMode
            ? "Only image files under 10 MB are supported here."
            : "Unsupported file type or file larger than 10 MB.",
        );
        return;
      }

      const accepted = valid.slice(0, remaining);
      if (accepted.length < incoming.length) {
        onNotice(`Added ${accepted.length} file(s); invalid or extra files were skipped.`);
      }

      const nextItems: ComposerAttachment[] = accepted.map((file) => {
        const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
        if (previewUrl) objectUrlsRef.current.add(previewUrl);
        return { id: crypto.randomUUID(), file, previewUrl };
      });

      const updated = [...current, ...nextItems];
      attachmentsRef.current = updated;
      setAttachments(updated);
    },
    [isImageMode, onNotice],
  );

  const removeAttachment = useCallback((id: string) => {
    const current = attachmentsRef.current;
    const target = current.find((item) => item.id === id);
    if (!target) return;

    if (target.previewUrl) {
      URL.revokeObjectURL(target.previewUrl);
      objectUrlsRef.current.delete(target.previewUrl);
    }

    const updated = current.filter((item) => item.id !== id);
    attachmentsRef.current = updated;
    setAttachments(updated);
  }, []);

  const clearAttachments = useCallback(() => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
    attachmentsRef.current = [];
    setAttachments([]);
  }, []);

  return { attachments, appendFiles, removeAttachment, clearAttachments };
}
