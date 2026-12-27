"use client";

import { useCallback, useMemo, useState } from "react";
import { Check, Code2, Copy, Download, FileText, X } from "lucide-react";
import { Button } from "@repo/ui/button";
import { ArtifactViewTabs } from "@repo/ui/artifact-view-tabs";
import { Textarea } from "@repo/ui/textarea";
import {
  downloadTextFile,
  formatCodeAsMarkdownFence,
  isMarkdownLanguage,
  parseCanvasInput,
  resolveArtifactExtension,
  type GeminiCanvasArtifact,
} from "@/common";
import { CANVAS_PANEL_STYLES } from "@/css/canvasPanel.styles";
import { useClipboardCopy } from "@/hooks";
import { setCanvasOpen, setCanvasPanelWidth, updateActiveCanvasContentThunk } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { useIsDesktopViewport } from "@/hooks/sharedHooks/useIsDesktopViewport";
import { MarkdownContent } from "./chat/markdownContent";
import { ResizableSidePanel } from "./shared/resizableSidePanel";
import { TooltipIconButton } from "./shared/tooltipIconButton";

function CanvasPanelBody({ artifact }: { artifact: GeminiCanvasArtifact }) {
  const dispatch = useAppDispatch();
  const panelWidthPx = useAppSelector((state) => state.workspaceUi.canvasPanelWidthPx);
  const updatePanelWidth = useCallback(
    (width: number) => dispatch(setCanvasPanelWidth(width)),
    [dispatch],
  );
  const isDocument = artifact.kind === "document" || isMarkdownLanguage(artifact.language);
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
    const safeName = artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "canvas";
    downloadTextFile(`${safeName}.${ext}`, parsedContent);
  };
  const isDesktop = useIsDesktopViewport();

  const content = (
    <>
      <header className={CANVAS_PANEL_STYLES.header}>
        <div className={CANVAS_PANEL_STYLES.lead}>
          {isDocument ? (
            <FileText className={CANVAS_PANEL_STYLES.kindIcon} />
          ) : (
            <Code2 className={CANVAS_PANEL_STYLES.kindIcon} />
          )}
          <div className={CANVAS_PANEL_STYLES.titleWrap}>
            <h2 className={CANVAS_PANEL_STYLES.title}>{artifact.title}</h2>
            <p className={CANVAS_PANEL_STYLES.language}>
              {artifact.language}
            </p>
          </div>
        </div>

        <div className={CANVAS_PANEL_STYLES.actions}>
          <ArtifactViewTabs value={tab} sourceMode="code" onValueChange={setTab} />

          <TooltipIconButton
            tooltip={copied ? "Copied" : "Copy content"}
            size="icon-sm"
            onClick={() => void copyText(parsedContent)}
            aria-label="Copy content"
            className={CANVAS_PANEL_STYLES.iconBtn}
          >
            {copied ? (
              <Check className={CANVAS_PANEL_STYLES.copiedIcon} />
            ) : (
              <Copy className={CANVAS_PANEL_STYLES.icon} />
            )}
          </TooltipIconButton>

          <TooltipIconButton
            tooltip="Download file"
            size="icon-sm"
            onClick={handleDownload}
            className={CANVAS_PANEL_STYLES.iconBtn}
          >
            <Download className={CANVAS_PANEL_STYLES.icon} />
          </TooltipIconButton>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => dispatch(setCanvasOpen(false))}
            aria-label="Close Canvas"
            className={CANVAS_PANEL_STYLES.iconBtn}
          >
            <X className={CANVAS_PANEL_STYLES.icon} />
          </Button>
        </div>
      </header>

      <div className={CANVAS_PANEL_STYLES.body}>
        {tab === "preview" && artifact.kind === "html" ? (
          <iframe
            title={artifact.title}
            sandbox="allow-scripts"
            srcDoc={parsedContent}
            className={CANVAS_PANEL_STYLES.iframe}
          />
        ) : tab === "preview" ? (
          <div className={CANVAS_PANEL_STYLES.previewScroll}>
            <div className={CANVAS_PANEL_STYLES.previewCard}>
              <MarkdownContent content={previewMarkdown} />
            </div>
          </div>
        ) : (
          <Textarea
            value={parsedContent}
            onChange={(event) => dispatch(updateActiveCanvasContentThunk(event.target.value))}
            spellCheck={false}
            className={CANVAS_PANEL_STYLES.textarea}
          />
        )}
      </div>
    </>
  );

  if (!isDesktop) {
    return (
      <aside
        aria-label="Gemini Canvas"
        className={CANVAS_PANEL_STYLES.mobileAside}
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
  const activeCanvas = useAppSelector((state) => state.workspaceUi.activeCanvas);

  if (!isOpen || !activeCanvas) return null;

  return (
    <CanvasPanelBody
      key={`${activeCanvas.id}:${activeCanvas.kind}:${activeCanvas.language}`}
      artifact={activeCanvas}
    />
  );
}
