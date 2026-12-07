"use client";

import { useState, type FormEvent } from "react";
import { Input } from "@repo/ui/input";
import { cn } from "@repo/ui/utils";

interface InlineRenameFormProps {
  initialTitle: string;
  ariaLabel: string;
  inputClassName?: string;
  formClassName?: string;
  onCommit: (nextTitle: string) => void;
  onCancel: () => void;
}

export function InlineRenameForm({
  initialTitle,
  ariaLabel,
  inputClassName,
  formClassName,
  onCommit,
  onCancel,
}: InlineRenameFormProps) {
  const [draftTitle, setDraftTitle] = useState(initialTitle);

  const commit = () => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onCommit(trimmed);
    } else {
      onCancel();
    }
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
          if (event.key === "Escape") onCancel();
        }}
        aria-label={ariaLabel}
        className={cn(
          "h-8 rounded-full border-gemini-accent bg-gemini-bg focus-visible:ring-0",
          inputClassName,
        )}
      />
    </form>
  );
}
