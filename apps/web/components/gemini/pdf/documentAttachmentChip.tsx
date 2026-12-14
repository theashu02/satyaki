"use client";

import { memo } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Loader2,
  X,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import type { GeminiAttachment } from "@/common/types";

function renderKindIcon(kind?: "pdf" | "csv" | "json") {
  switch (kind) {
    case "csv":
      return <FileSpreadsheet className="size-3.5 shrink-0 text-gemini-text-muted" />;
    case "json":
      return <FileCode2 className="size-3.5 shrink-0 text-gemini-text-muted" />;
    default:
      return <FileText className="size-3.5 shrink-0 text-gemini-text-muted" />;
  }
}

export const DocumentAttachmentChip = memo(function DocumentAttachmentChip({
  file,
  onRemove,
}: {
  file: GeminiAttachment;
  onRemove: (id: string) => void;
}) {
  const stage = file.documentUploadStage ?? "ready";
  const isUploading = stage === "uploading";
  const isFailed = stage === "error";
  const kindLabel = file.documentAttachmentKind?.toUpperCase() ?? "FILE";

  return (
    <Badge
      variant="outline"
      title={file.documentUploadError ?? file.name}
      className="h-7 max-w-64 gap-1.5 rounded-md border-gemini-border bg-gemini-surface px-2.5 text-xs font-normal text-gemini-text"
    >
      {isUploading ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin text-gemini-text-muted" />
      ) : isFailed ? (
        <AlertCircle className="size-3.5 shrink-0 text-destructive" />
      ) : (
        <CheckCircle2 className="size-3.5 shrink-0 text-gemini-success" />
      )}

      {renderKindIcon(file.documentAttachmentKind)}
      <span className="truncate">{file.name}</span>

      <span className="shrink-0 rounded-sm bg-gemini-surface-elevated px-1 py-0.5 text-[10px] font-medium text-gemini-text-subtle">
        {isUploading ? "Uploading" : isFailed ? "Error" : kindLabel}
      </span>

      <button
        type="button"
        onClick={() => onRemove(file.id)}
        aria-label={`Remove ${file.name}`}
        className="shrink-0 rounded-sm p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
      >
        <X className="size-3" />
      </button>
    </Badge>
  );
});
