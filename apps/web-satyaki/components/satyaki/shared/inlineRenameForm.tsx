"use client";

import { useRef, useState, type FormEvent } from "react";
import { Input } from "@repo/ui/input";
import { cn } from "@repo/ui/utils";
import { INLINE_RENAME_FORM_STYLES } from "@/css/shared.styles";

interface InlineRenameFormProps {
  initialTitle: string;
  inputClassName?: string;
  formClassName?: string;
  onCommit: (nextTitle: string) => void;
  onCancel: () => void;
}

export function InlineRenameForm({
  initialTitle,
  inputClassName,
  formClassName,
  onCommit,
  onCancel,
}: InlineRenameFormProps) {
  const [draftTitle, setDraftTitle] = useState(initialTitle);
  const settledRef = useRef(false);

  const cancel = () => {
    if (settledRef.current) return;
    settledRef.current = true;
    onCancel();
  };

  const commit = () => {
    if (settledRef.current) return;
    settledRef.current = true;
    const trimmed = draftTitle.trim();
    if (!trimmed || trimmed === initialTitle) {
      onCancel();
      return;
    }
    onCommit(trimmed);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    commit();
  };

  return (
    <form onSubmit={handleSubmit} className={formClassName}>
      <Input
        autoFocus
        value={draftTitle}
        onChange={(event) => setDraftTitle(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Escape") cancel();
        }}
        className={cn(INLINE_RENAME_FORM_STYLES.input, inputClassName)}
      />
    </form>
  );
}
