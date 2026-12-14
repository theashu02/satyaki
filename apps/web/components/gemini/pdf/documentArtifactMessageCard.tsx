"use client";

import { memo, useCallback } from "react";
import { Download, FileText } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import type { DocumentArtifactRefEvent } from "@satyaki/types";
import { useDocumentPdfQuery } from "@/hooks/queries/documents";
import { getDocumentPdfFileUrl } from "@/lib/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { openPdfDocument } from "@/store/slices/pdfWorkspaceSlice";

export interface DocumentArtifactMessageCardProps {
  conversationId: string;
  artifact: DocumentArtifactRefEvent;
}

export const DocumentArtifactMessageCard = memo(
  function DocumentArtifactMessageCard({
    conversationId,
    artifact,
  }: DocumentArtifactMessageCardProps) {
    const dispatch = useAppDispatch();
    const isSelected = useAppSelector(
      (state) =>
        state.pdfWorkspace.isPanelOpen &&
        state.pdfWorkspace.activeDocumentId === artifact.documentId,
    );

    const { data: meta } = useDocumentPdfQuery({
      documentId: artifact.documentId,
      chatId: conversationId,
      enabled: isSelected,
    });

    const resolvedVersion =
      meta?.document.currentVersion && meta.document.currentVersion > artifact.version
        ? meta.document.currentVersion
        : artifact.version;

    const handleOpen = useCallback(() => {
      dispatch(
        openPdfDocument({
          documentId: artifact.documentId,
          version: resolvedVersion,
          viewMode: "preview",
          chatId: conversationId,
        }),
      );
    }, [artifact.documentId, conversationId, dispatch, resolvedVersion]);

    const downloadHref = getDocumentPdfFileUrl(
      artifact.documentId,
      resolvedVersion,
      {
        download: true,
        chatId: conversationId,
      },
    );

    const statusLabel =
      meta?.document.status === "error"
        ? "Error"
        : meta?.document.status === "compiling"
          ? "Compiling"
          : "PDF Ready";

    return (
      <div
        data-slot="document-artifact-card"
        className={cn(
          "flex w-full max-w-md items-center justify-between gap-2 rounded-md border p-2.5 transition-colors",
          isSelected
            ? "border-gemini-outline bg-gemini-surface-hover"
            : "border-gemini-border bg-gemini-surface hover:bg-gemini-surface-hover/80",
        )}
      >
        <button
          type="button"
          onClick={handleOpen}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-gemini-surface-elevated text-gemini-text">
            <FileText className="size-4" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-sm font-medium text-gemini-text">
                {meta?.document.title ?? artifact.title}
              </p>
              <Badge
                variant="secondary"
                className="h-5 shrink-0 rounded-md px-1.5 text-[11px] font-medium tabular-nums"
              >
                v{resolvedVersion}
              </Badge>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-gemini-text-subtle">
              <span className="rounded-sm bg-gemini-surface-elevated px-1.5 py-0.5 text-[11px] text-gemini-text-muted">
                {statusLabel}
              </span>
              {artifact.templateId ? (
                <span className="truncate text-[11px]">
                  {artifact.templateId}
                </span>
              ) : null}
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <a
            href={downloadHref}
            download
            aria-label={`Download ${artifact.title}`}
            title="Download PDF"
            className="inline-flex size-8 items-center justify-center rounded-md text-gemini-text-muted transition-colors hover:bg-gemini-surface-elevated hover:text-gemini-text"
          >
            <Download className="size-4" />
          </a>
        </div>
      </div>
    );
  },
);
