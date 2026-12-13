"use client";

import { useCallback, useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileText,
  X,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { Textarea } from "@repo/ui/textarea";
import { MarkdownContent } from "./chat/markdownContent";
import { useClipboardCopy } from "@/hooks/useClipboardCopy";
import {
  formatCodeAsMarkdownFence,
  isMarkdownLanguage,
  parseCanvasInput,
} from "@/lib/gemini/canvasContent";
import { downloadTextFile } from "@/lib/gemini/download";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { updateActiveCanvasContentThunk } from "@/store/workspaceThunks";
import {
  setCanvasOpen,
  setCanvasPanelWidth,
} from "@/store/workspaceUiSlice";
import type { GeminiCanvasArtifact } from "@/types/gemini";
import {
  ResizableSidePanel,
  useIsDesktopViewport,
} from "./shared/resizableSidePanel";
import { TooltipIconButton } from "./shared/tooltipIconButton";
import { resolveArtifactExtension } from "@/lib/gemini/sidePanelSizing";

function CanvasPanelBody({ artifact }: { artifact: GeminiCanvasArtifact }) {
  const dispatch = useAppDispatch();
  const panelWidthPx = useAppSelector(
    (state) => state.workspaceUi.canvasPanelWidthPx,
  );
  const updatePanelWidth = useCallback(
    (width: number) => dispatch(setCanvasPanelWidth(width)),
    [dispatch],
  );
  const isDocument =
    artifact.kind === "document" || isMarkdownLanguage(artifact.language);
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const { copied, copyText } = useClipboardCopy(1800);

  const parsedContent = useMemo(
    () => parseCanvasInput(artifact.content, artifact.language),
    [artifact.content, artifact.language],
  );

  const previewMarkdown = useMemo(() => {
    if (isDocument) return parsedContent;
    return formatCodeAsMarkdownFence(parsedContent, artifact.language);
  }, [artifact.language, isDocument, parsedContent]);

  const handleDownload = () => {
    const ext = resolveArtifactExtension(artifact);
    const safeName =
      artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "canvas";
    downloadTextFile(`${safeName}.${ext}`, parsedContent);
  };
  const isDesktop = useIsDesktopViewport();

  const content = (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-gemini-border px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {isDocument ? (
            <FileText className="size-5 shrink-0 text-gemini-accent" />
          ) : (
            <Code2 className="size-5 shrink-0 text-gemini-accent" />
          )}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-medium text-gemini-text">
              {artifact.title}
            </h2>
            <p className="truncate text-xs uppercase tracking-wider text-gemini-text-subtle">
              {artifact.language}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Tabs
            value={tab}
            onValueChange={(next) => setTab(next as "preview" | "code")}
          >
            <TabsList className="h-8 rounded-full bg-gemini-surface p-0.5">
              <TabsTrigger
                value="preview"
                className="rounded-full px-3 text-xs data-active:border-transparent data-active:bg-gemini-surface-elevated data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-gemini-surface-elevated"
              >
                <Eye className="size-3.5" />
                <span>Preview</span>
              </TabsTrigger>
              <TabsTrigger
                value="code"
                className="rounded-full px-3 text-xs data-active:border-transparent data-active:bg-gemini-surface-elevated data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-gemini-surface-elevated"
              >
                <Code2 className="size-3.5" />
                <span>Code</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <TooltipIconButton
            tooltip={copied ? "Copied" : "Copy content"}
            size="icon-sm"
            onClick={() => void copyText(parsedContent)}
            aria-label="Copy content"
            className="rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            {copied ? (
              <Check className="size-4 text-gemini-success" />
            ) : (
              <Copy className="size-4" />
            )}
          </TooltipIconButton>

          <TooltipIconButton
            tooltip="Download file"
            size="icon-sm"
            onClick={handleDownload}
            aria-label="Download file"
            className="rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            <Download className="size-4" />
          </TooltipIconButton>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => dispatch(setCanvasOpen(false))}
            aria-label="Close Canvas"
            className="rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            <X className="size-4" />
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-hidden bg-gemini-surface/40">
        {tab === "preview" && artifact.kind === "html" ? (
          <iframe
            title={artifact.title}
            sandbox="allow-scripts"
            srcDoc={parsedContent}
            className="h-full w-full border-0 bg-gemini-preview"
          />
        ) : tab === "preview" ? (
          <div className="gemini-scrollbar h-full overflow-y-auto p-4 sm:p-6">
            <div className="mx-auto max-w-2xl rounded-3xl bg-gemini-surface-elevated p-5 shadow-xs sm:p-7">
              <MarkdownContent content={previewMarkdown} />
            </div>
          </div>
        ) : (
          <Textarea
            value={parsedContent}
            onChange={(event) =>
              dispatch(updateActiveCanvasContentThunk(event.target.value))
            }
            spellCheck={false}
            aria-label="Canvas source editor"
            className="gemini-scrollbar h-full w-full resize-none rounded-none border-0 bg-transparent p-5 font-mono text-xs leading-6 text-gemini-text shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
        )}
      </div>
    </>
  );

  if (!isDesktop) {
    return (
      <aside
        aria-label="Gemini Canvas"
        className="fixed inset-0 z-40 flex flex-col border-l border-gemini-border bg-gemini-bg"
      >
        {content}
      </aside>
    );
  }

  return (
    <ResizableSidePanel
      ariaLabel="Gemini Canvas"
      resizeLabel="Resize Canvas panel"
      width={panelWidthPx}
      onWidthChange={updatePanelWidth}
    >
      {content}
    </ResizableSidePanel>
  );
}

export function CanvasPanel() {
  const isOpen = useAppSelector((state) => state.workspaceUi.isCanvasOpen);
  const activeCanvas = useAppSelector(
    (state) => state.workspaceUi.activeCanvas,
  );

  if (!isOpen || !activeCanvas) return null;

  return (
    <CanvasPanelBody
      key={`${activeCanvas.id}:${activeCanvas.kind}:${activeCanvas.language}`}
      artifact={activeCanvas}
    />
  );
}
