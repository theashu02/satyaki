"use client";

import {
  ChevronDown,
  Download,
  FileText,
  Lock,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { Badge } from "./badge";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { Separator } from "./separator";
import { cn } from "./utils";

export interface PdfToolbarVersionOption {
  version: number;
  pageCount: number;
  changeSummary: string;
}

export interface PdfViewerToolbarProps {
  title: string;
  mode?: "generated" | "uploaded";
  isSigned?: boolean;
  selectedVersion: number;
  latestVersion: number;
  versions: readonly PdfToolbarVersionOption[];
  pageCount?: number | null;
  zoom: number;
  downloadHref: string;
  onSelectVersion: (version: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onClose: () => void;
  className?: string;
}

export function PdfViewerToolbar({
  title,
  mode,
  isSigned = false,
  selectedVersion,
  latestVersion,
  versions,
  pageCount,
  zoom,
  downloadHref,
  onSelectVersion,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onClose,
  className,
}: PdfViewerToolbarProps) {
  const isReadOnlyRevision = selectedVersion < latestVersion || isSigned;

  return (
    <header
      data-slot="pdf-viewer-toolbar"
      className={cn(
        "flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-3.5",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
          <FileText className="size-4" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="truncate text-sm font-medium text-foreground">
              {title}
            </h2>
            {isReadOnlyRevision ? (
              <Badge variant="outline" className="h-5 gap-1 px-1.5 text-[10px]">
                <Lock className="size-2.5" />
                {isSigned ? "Signed" : "Read-only"}
              </Badge>
            ) : null}
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {mode ? `${mode === "generated" ? "Generated" : "Uploaded"} PDF` : "PDF"}
            {pageCount ? ` · ${pageCount} ${pageCount === 1 ? "page" : "pages"}` : ""}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1 rounded-full px-2.5 text-xs"
                aria-label="Select PDF revision"
              />
            }
          >
            <span>v{selectedVersion}</span>
            <ChevronDown className="size-3.5 opacity-70" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {versions.map((v) => (
              <DropdownMenuItem
                key={v.version}
                onClick={() => onSelectVersion(v.version)}
                className="flex flex-col items-start gap-0.5 py-2"
              >
                <div className="flex w-full items-center justify-between text-xs font-medium">
                  <span>
                    v{v.version}
                    {v.version === latestVersion ? " (Latest)" : " (Read-only)"}
                  </span>
                  <span className="text-muted-foreground">
                    {v.pageCount}p
                  </span>
                </div>
                <span className="line-clamp-1 text-[11px] text-muted-foreground">
                  {v.changeSummary}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Separator orientation="vertical" className="mx-1 hidden h-auto sm:block" />

        <div className="hidden items-center gap-0.5 sm:flex">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onZoomOut}
            disabled={zoom <= 0.5}
            aria-label="Zoom out"
            className="rounded-full"
          >
            <Minus className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onZoomReset}
            className="h-7 min-w-12 rounded-full px-2 text-xs tabular-nums"
            aria-label="Reset zoom"
          >
            {Math.round(zoom * 100)}%
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onZoomIn}
            disabled={zoom >= 2.0}
            aria-label="Zoom in"
            className="rounded-full"
          >
            <Plus className="size-3.5" />
          </Button>
        </div>

        <a
          href={downloadHref}
          download
          aria-label="Download PDF"
          className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Download className="size-4" />
        </a>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close PDF preview"
          className="rounded-full"
        >
          <X className="size-4" />
        </Button>
      </div>
    </header>
  );
}
