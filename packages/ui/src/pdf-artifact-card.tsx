"use client";

import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  Lock,
} from "lucide-react";
import { Badge } from "./badge";
import { Button } from "./button";
import { cn } from "./utils";

export type PdfArtifactCardStage =
  | "queued"
  | "reading"
  | "rendering"
  | "verifying"
  | "ready"
  | "failed";

export interface PdfArtifactCardProps {
  title: string;
  stage: PdfArtifactCardStage;
  version?: number | null;
  pageCount?: number | null;
  mode?: "generated" | "uploaded" | null;
  isSigned?: boolean;
  isSelected?: boolean;
  errorMessage?: string | null;
  onPreview?: () => void;
  downloadHref?: string | null;
  className?: string;
}

const STAGE_LABELS: Record<PdfArtifactCardStage, string> = {
  queued: "Queued",
  reading: "Reading",
  rendering: "Rendering",
  verifying: "Verifying",
  ready: "Ready",
  failed: "Failed",
};

export function PdfArtifactCard({
  title,
  stage,
  version,
  pageCount,
  mode,
  isSigned = false,
  isSelected = false,
  errorMessage,
  onPreview,
  downloadHref,
  className,
}: PdfArtifactCardProps) {
  const isPending =
    stage === "queued" ||
    stage === "reading" ||
    stage === "rendering" ||
    stage === "verifying";
  const isReady = stage === "ready";
  const isFailed = stage === "failed";

  return (
    <div
      data-slot="pdf-artifact-card"
      data-stage={stage}
      className={cn(
        "flex w-full max-w-md flex-col gap-2.5 rounded-2xl border p-3.5 transition-colors",
        isSelected
          ? "border-primary/60 bg-accent/40"
          : "border-border bg-card/80 hover:bg-accent/20",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl",
              isFailed
                ? "bg-destructive/10 text-destructive"
                : "bg-muted text-foreground",
            )}
          >
            {isPending ? (
              <Loader2 className="size-4.5 animate-spin" />
            ) : isFailed ? (
              <AlertCircle className="size-4.5" />
            ) : (
              <FileText className="size-4.5" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {title}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {mode ? (
                <span className="capitalize">{mode} PDF</span>
              ) : (
                <span>PDF</span>
              )}
              {version ? <span>· v{version}</span> : null}
              {pageCount ? (
                <span>
                  · {pageCount} {pageCount === 1 ? "page" : "pages"}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isSigned ? (
            <Badge variant="outline" className="gap-1 text-[11px]">
              <Lock className="size-3" />
              Signed
            </Badge>
          ) : null}
          <Badge
            variant={isFailed ? "destructive" : isReady ? "secondary" : "outline"}
            className="gap-1 text-[11px]"
          >
            {isReady ? <CheckCircle2 className="size-3" /> : null}
            {STAGE_LABELS[stage]}
          </Badge>
        </div>
      </div>

      {isFailed && errorMessage ? (
        <p className="rounded-xl bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
          {errorMessage}
        </p>
      ) : null}

      {isReady && (onPreview || downloadHref) ? (
        <div className="flex items-center gap-2 pt-0.5">
          {onPreview ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={onPreview}
              className="h-8 gap-1.5 rounded-full px-3 text-xs"
            >
              <Eye className="size-3.5" />
              <span>Preview</span>
            </Button>
          ) : null}
          {downloadHref ? (
            <a
              href={downloadHref}
              download
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Download className="size-3.5" />
              <span>Download</span>
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
