"use client";

import { memo } from "react";
import { AlertCircle, BookOpen, FileCode2, Loader2, Wrench } from "lucide-react";
import { cn } from "@repo/ui/utils";
import type {
  DocumentAgentToolStatus,
  DocumentToolStatusEvent,
} from "@satyaki/types";

const STATUS_LABELS: Record<DocumentAgentToolStatus, string> = {
  reading_source: "Reading source",
  editing_latex: "Editing LaTeX",
  compiling_pdf: "Compiling PDF",
  fixing_latex: "Fixing LaTeX",
  ready: "PDF ready",
  failed: "Compilation failed",
};

function renderStatusIcon(status: DocumentAgentToolStatus) {
  switch (status) {
    case "reading_source":
      return <BookOpen className="size-3.5 shrink-0 text-gemini-text-muted" />;
    case "editing_latex":
      return <FileCode2 className="size-3.5 shrink-0 text-gemini-text-muted" />;
    case "compiling_pdf":
      return <Loader2 className="size-3.5 shrink-0 animate-spin text-gemini-text-muted" />;
    case "fixing_latex":
      return <Wrench className="size-3.5 shrink-0 text-gemini-text-muted" />;
    case "failed":
      return <AlertCircle className="size-3.5 shrink-0 text-destructive" />;
    case "ready":
      return null;
  }
}

export interface DocumentStatusIndicatorProps {
  event: DocumentToolStatusEvent;
  className?: string;
}

/**
 * Subtle neutral inline status bar for LaTeX PDF agent lifecycle transitions
 * (`reading_source`, `editing_latex`, `compiling_pdf`, `fixing_latex`).
 */
export const DocumentStatusIndicator = memo(function DocumentStatusIndicator({
  event,
  className,
}: DocumentStatusIndicatorProps) {
  if (event.status === "ready") {
    return null;
  }

  const label = STATUS_LABELS[event.status];
  const detail = event.error ?? event.message ?? event.title;
  const isError = event.status === "failed";

  return (
    <div
      role="status"
      aria-live="polite"
      data-document-status={event.status}
      className={cn(
        "mb-2 inline-flex max-w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs",
        isError
          ? "border-destructive/30 bg-destructive/5 text-destructive"
          : "border-gemini-border bg-gemini-surface text-gemini-text-muted",
        className,
      )}
    >
      {renderStatusIcon(event.status)}
      <span className="shrink-0 font-medium text-gemini-text">{label}</span>
      {event.version ? (
        <span className="shrink-0 rounded-sm bg-gemini-surface-elevated px-1.5 py-0.5 text-[11px] font-medium text-gemini-text-subtle">
          v{event.version}
        </span>
      ) : null}
      {detail ? (
        <span className="min-w-0 truncate text-gemini-text-subtle">
          {detail}
        </span>
      ) : null}
    </div>
  );
});
