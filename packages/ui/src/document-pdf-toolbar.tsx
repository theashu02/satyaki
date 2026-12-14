"use client";

import {
  ChevronDown,
  Download,
  FileText,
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
import { ArtifactViewTabs } from "./artifact-view-tabs";
import { cn } from "./utils";

export interface DocumentPdfVersionOption {
  version: number;
  promptSummary: string;
  templateId?: string;
  status?: string;
  createdAt?: string;
}

export interface DocumentPdfToolbarProps {
  title: string;
  templateId?: string;
  activeVersion: number;
  latestVersion: number;
  versions: readonly DocumentPdfVersionOption[];
  pageCount?: number | null;
  zoom?: number;
  viewMode: "preview" | "latex";
  downloadHref: string | null;
  onSelectVersion: (version: number) => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onZoomReset?: () => void;
  onChangeViewMode: (viewMode: "preview" | "latex") => void;
  onClose: () => void;
  className?: string;
}

export function DocumentPdfToolbar({
  title,
  templateId,
  activeVersion,
  latestVersion,
  versions,
  pageCount,
  zoom = 1,
  viewMode,
  downloadHref,
  onSelectVersion,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onChangeViewMode,
  onClose,
  className,
}: DocumentPdfToolbarProps) {
  const showZoom =
    viewMode === "preview" &&
    typeof onZoomIn === "function" &&
    typeof onZoomOut === "function" &&
    typeof onZoomReset === "function";

  const metaParts = [
    templateId || null,
    `v${activeVersion}`,
    pageCount ? `${pageCount} ${pageCount === 1 ? "page" : "pages"}` : null,
  ].filter(Boolean);

  return (
    <header
      data-slot="document-pdf-toolbar"
      className={cn(
        "flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-3.5",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
          <FileText className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-medium text-foreground">
            {title}
          </h2>
          <p className="truncate text-[11px] text-muted-foreground">
            {metaParts.join(" · ")}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1 rounded-md px-2.5 text-xs tabular-nums"
                aria-label="Select document version"
              />
            }
          >
            <span>v{activeVersion}</span>
            <ChevronDown className="size-3.5 opacity-70" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {versions.map((ver) => (
              <DropdownMenuItem
                key={ver.version}
                onClick={() => onSelectVersion(ver.version)}
                className="flex flex-col items-start gap-0.5 py-2"
              >
                <div className="flex w-full items-center justify-between gap-2 text-xs font-medium">
                  <span>
                    v{ver.version}
                    {ver.version === latestVersion ? " (Latest)" : ""}
                  </span>
                  {ver.version === activeVersion ? (
                    <Badge
                      variant="secondary"
                      className="h-4 rounded-sm px-1.5 text-[10px]"
                    >
                      Active
                    </Badge>
                  ) : null}
                </div>
                <span className="line-clamp-1 text-[11px] text-muted-foreground">
                  {ver.promptSummary || `Revision v${ver.version}`}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

         {showZoom ? (
          <div className="hidden items-center gap-0.5 sm:flex">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onZoomOut}
              disabled={zoom <= 0.5}
              aria-label="Zoom out"
              className="size-7 rounded-md"
            >
              <Minus className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={onZoomReset}
              aria-label="Reset zoom"
              className="h-7 min-w-10 rounded-md px-1 text-xs tabular-nums"
            >
              {Math.round(zoom * 100)}%
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onZoomIn}
              disabled={zoom >= 2.0}
              aria-label="Zoom in"
              className="size-7 rounded-md"
            >
              <Plus className="size-3.5" />
            </Button>
          </div>
        ) : null}

        <ArtifactViewTabs
          value={viewMode}
          sourceMode="latex"
          onValueChange={onChangeViewMode}
        />

        {downloadHref ? (
          <a
            href={downloadHref}
            download
            aria-label="Download PDF"
            title="Download PDF"
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Download className="size-4" />
          </a>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground/40"
          >
            <Download className="size-4" />
          </span>
        )}

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close PDF panel"
          className="rounded-md"
        >
          <X className="size-4" />
        </Button>
      </div>
    </header>
  );
}
