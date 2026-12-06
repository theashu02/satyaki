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
import { cn } from "@repo/ui/utils";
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
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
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
    const blob = new Blob([artifact.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${ext}`;
    link.click();
    URL.revokeObjectURL(url);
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
            <div className="flex items-center rounded-full bg-[var(--gemini-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setTab("preview")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  tab === "preview"
                    ? "bg-[var(--gemini-surface-elevated)] text-[var(--gemini-text)] shadow-xs"
                    : "text-[var(--gemini-text-muted)] hover:text-[var(--gemini-text)]",
                )}
              >
                <Eye className="size-3.5" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("code")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  tab === "code"
                    ? "bg-[var(--gemini-surface-elevated)] text-[var(--gemini-text)] shadow-xs"
                    : "text-[var(--gemini-text-muted)] hover:text-[var(--gemini-text)]",
                )}
              >
                <Code2 className="size-3.5" />
                <span>Code</span>
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => void handleCopy()}
            title="Copy content"
            className="flex size-8 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
          >
            {copied ? (
              <Check className="size-4 text-emerald-500" />
            ) : (
              <Copy className="size-4" />
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            title="Download file"
            className="flex size-8 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
          >
            <Download className="size-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Canvas"
            className="flex size-8 items-center justify-center rounded-full text-[var(--gemini-text-muted)] transition-colors hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]"
          >
            <X className="size-4" />
          </button>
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
          <textarea
            value={artifact.content}
            onChange={(event) => onUpdateContent(event.target.value)}
            spellCheck={false}
            aria-label="Canvas source editor"
            className="gemini-scrollbar h-full w-full resize-none border-0 bg-transparent p-5 font-mono text-[13px] leading-6 text-[var(--gemini-text)] outline-none"
          />
        )}
      </div>
    </aside>
  );
}
