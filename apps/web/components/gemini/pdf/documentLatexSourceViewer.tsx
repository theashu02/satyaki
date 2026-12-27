"use client";

import { Check, Copy } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";
import { Textarea } from "@repo/ui/textarea";
import { DOCUMENT_LATEX_VIEWER_STYLES } from "@/css/pdf.styles";
import { useClipboardCopy } from "@/hooks";
import { useDocumentLatexSourceQuery } from "@/hooks/queries";

export interface DocumentLatexSourceViewerProps {
  documentId: string;
  version: number;
  chatId?: string | null;
  warnings?: readonly string[];
}

export function DocumentLatexSourceViewer({
  documentId,
  version,
  chatId,
  warnings = [],
}: DocumentLatexSourceViewerProps) {
  const {
    data: source = "",
    isLoading,
    error,
  } = useDocumentLatexSourceQuery({
    documentId,
    version,
    chatId,
  });
  const { copied, copyText } = useClipboardCopy(1800);
  const CopyIcon = copied ? Check : Copy;

  if (isLoading) {
    return (
      <div className={DOCUMENT_LATEX_VIEWER_STYLES.skeletonRoot}>
        <Skeleton className={DOCUMENT_LATEX_VIEWER_STYLES.skeletonHeader} />
        <Skeleton className={DOCUMENT_LATEX_VIEWER_STYLES.skeletonBody} />
      </div>
    );
  }

  if (error) {
    return (
      <div className={DOCUMENT_LATEX_VIEWER_STYLES.errorRoot}>
        <div className={DOCUMENT_LATEX_VIEWER_STYLES.errorCard}>
          <p className={DOCUMENT_LATEX_VIEWER_STYLES.errorTitle}>Unable to load LaTeX source</p>
          <p className={DOCUMENT_LATEX_VIEWER_STYLES.errorMessage}>{error.message}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={DOCUMENT_LATEX_VIEWER_STYLES.root}>
      <div className={DOCUMENT_LATEX_VIEWER_STYLES.header}>
        <div className={DOCUMENT_LATEX_VIEWER_STYLES.metaRow}>
          <span className={DOCUMENT_LATEX_VIEWER_STYLES.fileName}>v{version}.tex</span>
          {warnings.length > 0 ? (
            <Badge variant="outline" className={DOCUMENT_LATEX_VIEWER_STYLES.warningsBadge}>
              {warnings.length} {warnings.length === 1 ? "warning" : "warnings"}
            </Badge>
          ) : null}
        </div>

        <Button
          variant="outline"
          size="xs"
          onClick={() => void copyText(source)}
          className={DOCUMENT_LATEX_VIEWER_STYLES.copyBtn}
        >
          <CopyIcon
            className={
              copied
                ? DOCUMENT_LATEX_VIEWER_STYLES.copyIconDone
                : DOCUMENT_LATEX_VIEWER_STYLES.copyIcon
            }
          />
          <span>{copied ? "Copied" : "Copy"}</span>
        </Button>
      </div>

      <div className={DOCUMENT_LATEX_VIEWER_STYLES.sourceWrap}>
        <Textarea
          value={source}
          readOnly
          spellCheck={false}
          className={DOCUMENT_LATEX_VIEWER_STYLES.textarea}
        />
      </div>
    </div>
  );
}
