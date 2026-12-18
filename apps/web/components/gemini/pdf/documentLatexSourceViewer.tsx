"use client";

import { Check, Copy } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";
import { Textarea } from "@repo/ui/textarea";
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

  if (isLoading) {
    return (
      <div className="flex h-full flex-col gap-3 p-4">
        <Skeleton className="h-8 w-full rounded-md" />
        <Skeleton className="h-full w-full rounded-md" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-sm rounded-md border border-gemini-border bg-gemini-surface p-5 text-center">
          <p className="text-sm font-medium text-gemini-text">
            Unable to load LaTeX source
          </p>
          <p className="mt-2 text-xs text-gemini-text-muted">
            {error.message}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-gemini-bg">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-gemini-border bg-gemini-surface/50 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-gemini-text-muted">
            v{version}.tex
          </span>
          {warnings.length > 0 ? (
            <Badge
              variant="outline"
              className="h-5 rounded-md border-gemini-border px-1.5 text-[10px] text-gemini-text-subtle"
            >
              {warnings.length} {warnings.length === 1 ? "warning" : "warnings"}
            </Badge>
          ) : null}
        </div>

        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => void copyText(source)}
          className="h-7 gap-1.5 rounded-md px-2.5 text-xs"
        >
          {copied ? (
            <>
              <Check className="size-3 text-gemini-success" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3" />
              <span>Copy</span>
            </>
          )}
        </Button>
      </div>

      <div className="min-h-0 flex-1 bg-gemini-surface/30">
        <Textarea
          value={source}
          readOnly
          spellCheck={false}
          aria-label="LaTeX source"
          className="gemini-scrollbar h-full w-full resize-none rounded-none border-0 bg-transparent p-4 font-mono text-xs leading-6 text-gemini-text shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
      </div>
    </div>
  );
}
