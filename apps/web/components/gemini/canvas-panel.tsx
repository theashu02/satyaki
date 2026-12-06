"use client";

import { useState } from "react";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { useTransientFlag } from "@/hooks/useTransientState";
import { downloadTextFile } from "@/lib/gemini/download";
import type { GeminiCanvasArtifact } from "@/types/gemini";
import { MarkdownRenderer } from "./markdown-renderer";

interface CanvasPanelProps {
  artifact: GeminiCanvasArtifact;
  onUpdateContent: (content: string) => void;
  onClose: () => void;
}

export function CanvasPanel({
  artifact,
  onUpdateContent,
  onClose,
}: CanvasPanelProps) {
  const canPreview = artifact.kind === "html" || artifact.kind === "document";
  const [tab, setTab] = useState<"preview" | "code">(
    canPreview ? "preview" : "code",
  );
  const { active: copied, trigger: triggerCopied } = useTransientFlag(1800);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.content);
      triggerCopied();
    } catch {
      // Clipboard write unavailable in restricted context
    }
  };

  const handleDownload = () => {
    const ext =
      artifact.language === "html"
        ? "html"
        : artifact.language === "typescript" || artifact.language === "ts"
          ? "ts"
          : artifact.language === "tsx"
            ? "tsx"
            : artifact.kind === "document"
              ? "md"
              : "txt";
    const safeName =
      artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "canvas";
    downloadTextFile(`${safeName}.${ext}`, artifact.content);
  };

  return (
    <aside
      aria-label="Gemini Canvas"
      className="fixed inset-0 z-40 flex flex-col border-l border-[var(--gemini-border)] bg-[var(--gemini-bg)] lg:static lg:z-auto lg:h-full lg:w-[48%] lg:min-w-[420px] lg:max-w-[720px]"
    >
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--gemini-border)] px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[var(--gemini-surface)] text-[var(--gemini-accent)]">
            {artifact.kind === "document" ? (
              <FileText className="size-4" />
            ) : (
              <Code2 className="size-4" />
            )}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-medium text-[var(--gemini-text)]">
              {artifact.title}
            </h2>
            <p className="text-[11px] uppercase tracking-wider text-[var(--gemini-text-subtle)]">
              Canvas · {artifact.language}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {canPreview ? (
            <Tabs
              value={tab}
              onValueChange={(next) => setTab(next as "preview" | "code")}
            >
              <TabsList className="h-8 rounded-full bg-[var(--gemini-surface)] p-0.5">
                <TabsTrigger
                  value="preview"
                  className="rounded-full px-3 text-xs data-active:bg-[var(--gemini-surface-elevated)] data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-[var(--gemini-surface-elevated)]"
                >
                  <Eye className="size-3.5" />
                  <span>Preview</span>
                </TabsTrigger>
                <TabsTrigger
                  value="code"
                  className="rounded-full px-3 text-xs data-active:bg-[var(--gemini-surface-elevated)] data-active:shadow-xs dark:data-active:border-transparent dark:data-active:bg-[var(--gemini-surface-elevated)]"
                >
                  <Code2 className="size-3.5" />
                  <span>Code</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          ) : null}

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void handleCopy()}
                  aria-label="Copy content"
                  className="rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
                >
                  {copied ? (
                    <Check className="size-4 text-emerald-500" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                </Button>
              }
            />
            <TooltipContent>{copied ? "Copied" : "Copy content"}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={handleDownload}
                  aria-label="Download file"
                  className="rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
                >
                  <Download className="size-4" />
                </Button>
              }
            />
            <TooltipContent>Download file</TooltipContent>
          </Tooltip>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close Canvas"
            className="rounded-full text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
          >
            <X className="size-4" />
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-hidden bg-[var(--gemini-surface)]/40">
        {tab === "preview" && artifact.kind === "html" ? (
          <iframe
            title={artifact.title}
            sandbox="allow-scripts"
            srcDoc={artifact.content}
            className="h-full w-full border-0 bg-white"
          />
        ) : tab === "preview" && artifact.kind === "document" ? (
          <div className="gemini-scrollbar h-full overflow-y-auto p-6">
            <div className="mx-auto max-w-2xl rounded-3xl bg-[var(--gemini-surface-elevated)] p-6 shadow-xs sm:p-8">
              <MarkdownRenderer content={artifact.content} />
            </div>
          </div>
        ) : (
          <Textarea
            value={artifact.content}
            onChange={(event) => onUpdateContent(event.target.value)}
            spellCheck={false}
            aria-label="Canvas source editor"
            className="gemini-scrollbar h-full w-full resize-none rounded-none border-0 bg-transparent p-5 font-mono text-[13px] leading-6 text-[var(--gemini-text)] shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
        )}
      </div>
    </aside>
  );
}
