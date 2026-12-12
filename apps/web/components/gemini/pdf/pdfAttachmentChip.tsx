"use client";

import { memo, useCallback } from "react";
import { AlertCircle, CheckCircle2, FileText, Loader2, X } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import type { PdfJobPublicStatus } from "@satyaki/types";
import {
  isTerminalPdfJobState,
  usePdfJobQuery,
} from "@/hooks/queries/pdf";
import { updateAttachment } from "@/store/composerSlice";
import { useAppDispatch } from "@/store/hooks";
import { openPdfViewer } from "@/store/workspaceUiSlice";
import type { GeminiAttachment } from "@/types/gemini";

export const PdfAttachmentChip = memo(function PdfAttachmentChip({
  file,
  chatId,
  onRemove,
}: {
  file: GeminiAttachment;
  chatId: string | null;
  onRemove: (id: string) => void;
}) {
  const dispatch = useAppDispatch();

  const shouldPoll =
    Boolean(file.pdfJobId) && !isTerminalPdfJobState(file.pdfStage);

  const handleSettled = useCallback(
    (status: PdfJobPublicStatus) => {
      dispatch(
        updateAttachment({
          id: file.id,
          patch: {
            pdfStage: status.state,
            pdfArtifactId: status.artifactId ?? file.pdfArtifactId,
            pdfError: status.errorMessage ?? undefined,
          },
        }),
      );
    },
    [dispatch, file.id, file.pdfArtifactId],
  );

  const { data: liveStatus } = usePdfJobQuery({
    jobId: file.pdfJobId ?? null,
    chatId,
    enabled: shouldPoll,
    onSettled: handleSettled,
  });

  const stage = liveStatus?.state ?? file.pdfStage ?? "queued";
  const artifactId = liveStatus?.artifactId ?? file.pdfArtifactId;
  const errorMsg = liveStatus?.errorMessage ?? file.pdfError;
  const isReady = stage === "ready" && Boolean(artifactId);
  const isFailed = stage === "failed";
  const isPending = !isReady && !isFailed;

  const handleOpenPreview = () => {
    if (!isReady || !artifactId || !chatId) return;
    dispatch(openPdfViewer({ chatId, artifactId, version: 1 }));
  };

  return (
    <Badge
      variant="outline"
      title={errorMsg ?? file.name}
      className="h-7 max-w-60 gap-1.5 border-gemini-border bg-gemini-surface px-2.5 text-xs font-normal text-gemini-text"
    >
      {isPending ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin text-gemini-accent" />
      ) : isFailed ? (
        <AlertCircle className="size-3.5 shrink-0 text-destructive" />
      ) : (
        <CheckCircle2 className="size-3.5 shrink-0 text-gemini-success" />
      )}
      <button
        type="button"
        onClick={handleOpenPreview}
        disabled={!isReady}
        className="flex min-w-0 items-center gap-1 text-left disabled:cursor-default"
      >
        <FileText className="size-3 shrink-0 text-gemini-text-muted" />
        <span className="truncate">{file.name}</span>
        {isPending ? (
          <span className="shrink-0 text-[10px] text-gemini-text-subtle">
            · Inspecting
          </span>
        ) : isFailed ? (
          <span className="shrink-0 text-[10px] text-destructive">
            · Rejected
          </span>
        ) : null}
      </button>
      <button
        type="button"
        onClick={() => onRemove(file.id)}
        aria-label={`Remove ${file.name}`}
        className="shrink-0 rounded-full p-0.5 text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
      >
        <X className="size-3" />
      </button>
    </Badge>
  );
});
