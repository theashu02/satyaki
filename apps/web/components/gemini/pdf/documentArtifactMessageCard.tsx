"use client";

import { memo } from "react";
import { Download, FileText } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import type { DocumentArtifactRefEvent } from "@satyaki/types";
import { DOCUMENT_ARTIFACT_CARD_STYLES } from "@/css/pdf.styles";
import { useDocumentPdfQuery } from "@/hooks/queries";
import { getDocumentPdfFileUrl } from "@/lib/api";
import { openPdfDocument } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { Button } from "@repo/ui/button";
import Link from "next/link";

const STATUS_LABELS: Record<string, string> = {
  error: "Error",
  compiling: "Compiling",
};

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

    const downloadHref = getDocumentPdfFileUrl(artifact.documentId, resolvedVersion, {
      download: true,
      chatId: conversationId,
    });
    const statusLabel = (meta?.document.status && STATUS_LABELS[meta.document.status]) || "PDF Ready";

    return (
      <div
        className={cn(
          DOCUMENT_ARTIFACT_CARD_STYLES.root,
          isSelected
            ? DOCUMENT_ARTIFACT_CARD_STYLES.rootSelected
            : DOCUMENT_ARTIFACT_CARD_STYLES.rootIdle,
        )}
      >
        <Button
          onClick={() =>
            dispatch(
              openPdfDocument({
                documentId: artifact.documentId,
                version: resolvedVersion,
                viewMode: "preview",
                chatId: conversationId,
              }),
            )
          }
          className={DOCUMENT_ARTIFACT_CARD_STYLES.mainBtn}
        >
          <span className={DOCUMENT_ARTIFACT_CARD_STYLES.iconWrap}>
            <FileText className={DOCUMENT_ARTIFACT_CARD_STYLES.icon} />
          </span>

          <div className={DOCUMENT_ARTIFACT_CARD_STYLES.textWrap}>
            <div className={DOCUMENT_ARTIFACT_CARD_STYLES.titleRow}>
              <p className={DOCUMENT_ARTIFACT_CARD_STYLES.title}>
                {meta?.document.title ?? artifact.title}
              </p>
              <Badge variant="secondary" className={DOCUMENT_ARTIFACT_CARD_STYLES.versionBadge}>
                v{resolvedVersion}
              </Badge>
            </div>

            <div className={DOCUMENT_ARTIFACT_CARD_STYLES.metaRow}>
              <span className={DOCUMENT_ARTIFACT_CARD_STYLES.statusPill}>{statusLabel}</span>
              {artifact.templateId ? (
                <span className={DOCUMENT_ARTIFACT_CARD_STYLES.templateText}>
                  {artifact.templateId}
                </span>
              ) : null}
            </div>
          </div>
        </Button>

        <Link
          href={downloadHref}
          download
          className={DOCUMENT_ARTIFACT_CARD_STYLES.downloadLink}
        >
          <Download className={DOCUMENT_ARTIFACT_CARD_STYLES.icon} />
        </Link>
      </div>
    );
  },
);
