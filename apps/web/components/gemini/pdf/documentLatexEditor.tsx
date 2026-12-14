"use client";

import { useCallback, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Play,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";
import { Textarea } from "@repo/ui/textarea";
import type { PdfCompileError } from "@satyaki/types";
import { useClipboardCopy } from "@/common/hooks/useClipboardCopy";
import {
  useCompileManualTexMutation,
  useDocumentLatexSourceQuery,
} from "@/hooks/queries/documents";
import { DocumentCompileFailedError } from "@/lib/api";
import { LatexCompileFeedback } from "./latexCompileFeedback";

export interface DocumentLatexEditorProps {
  documentId: string;
  version: number;
  expectedLatestVersion: number;
  chatId?: string | null;
  warnings?: readonly string[];
  onCompiledVersion: (newVersion: number) => void;
  onSwitchToPreview: () => void;
}

export function DocumentLatexEditor({
  documentId,
  version,
  expectedLatestVersion,
  chatId,
  warnings = [],
  onCompiledVersion,
  onSwitchToPreview,
}: DocumentLatexEditorProps) {
  const {
    data: fetchedSource = "",
    isLoading,
    error: loadError,
  } = useDocumentLatexSourceQuery({
    documentId,
    version,
    chatId,
  });

  const { mutateAsync: compileManualAsync, isPending: isCompiling } =
    useCompileManualTexMutation();

  const { copied, copyText } = useClipboardCopy(1800);

  const sourceKey = `${documentId}:v${version}`;
  const [draftOverride, setDraftOverride] = useState<{
    key: string;
    value: string;
  } | null>(null);
  const [compileErrors, setCompileErrors] = useState<PdfCompileError[]>([]);
  const [rawLogTail, setRawLogTail] = useState<string>("");
  const [genericError, setGenericError] = useState<string | null>(null);
  const [compiledBannerVersion, setCompiledBannerVersion] = useState<
    number | null
  >(null);

  const currentCode =
    draftOverride?.key === sourceKey ? draftOverride.value : fetchedSource;
  const isDirty =
    draftOverride?.key === sourceKey && draftOverride.value !== fetchedSource;

  const handleReset = useCallback(() => {
    setDraftOverride(null);
    setCompileErrors([]);
    setRawLogTail("");
    setGenericError(null);
  }, []);

  const handleCompile = useCallback(async () => {
    if (!currentCode.trim() || isCompiling) return;
    setCompileErrors([]);
    setRawLogTail("");
    setGenericError(null);
    setCompiledBannerVersion(null);

    try {
      const result = await compileManualAsync({
        documentId,
        sourceCode: currentCode,
        promptSummary: `Manual edit from v${version}`,
        expectedVersion: expectedLatestVersion,
      });
      setDraftOverride(null);
      setCompiledBannerVersion(result.version);
      onCompiledVersion(result.version);
    } catch (err) {
      if (err instanceof DocumentCompileFailedError) {
        setCompileErrors(err.errors);
        setRawLogTail(err.rawLogTail);
        if (err.errors.length === 0) {
          setGenericError(err.message);
        }
      } else {
        setGenericError(
          err instanceof Error ? err.message : "Failed to recompile LaTeX.",
        );
      }
    }
  }, [
    compileManualAsync,
    currentCode,
    documentId,
    expectedLatestVersion,
    isCompiling,
    onCompiledVersion,
    version,
  ]);

  if (isLoading) {
    return (
      <div className="flex h-full flex-col gap-3 p-4">
        <Skeleton className="h-8 w-full rounded-md" />
        <Skeleton className="h-full w-full rounded-md" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="flex max-w-sm flex-col items-center gap-2 rounded-md border border-gemini-border bg-gemini-surface p-5 text-center">
          <AlertCircle className="size-5 text-destructive" />
          <p className="text-sm font-medium text-gemini-text">
            Unable to load LaTeX source
          </p>
          <p className="text-xs text-gemini-text-muted">{loadError.message}</p>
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
          {isDirty ? (
            <Badge
              variant="secondary"
              className="h-5 rounded-md px-1.5 text-[10px] font-medium"
            >
              Modified
            </Badge>
          ) : null}
          {warnings.length > 0 ? (
            <Badge
              variant="outline"
              className="h-5 rounded-md border-gemini-border px-1.5 text-[10px] text-gemini-text-subtle"
            >
              {warnings.length} {warnings.length === 1 ? "warning" : "warnings"}
            </Badge>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {isDirty ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleReset}
              disabled={isCompiling}
              className="h-7 gap-1 rounded-md px-2 text-xs text-gemini-text-muted hover:text-gemini-text"
            >
              <RotateCcw className="size-3" />
              <span>Reset</span>
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => void copyText(currentCode)}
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

          <Button
            type="button"
            size="xs"
            onClick={() => void handleCompile()}
            disabled={isCompiling || !currentCode.trim()}
            className="h-7 gap-1.5 rounded-md px-2.5 text-xs"
          >
            {isCompiling ? (
              <>
                <Loader2 className="size-3 animate-spin" />
                <span>Compiling...</span>
              </>
            ) : (
              <>
                <Play className="size-3" />
                <span>Save &amp; Recompile</span>
              </>
            )}
          </Button>
        </div>
      </div>

      <LatexCompileFeedback
        compiledBannerVersion={compiledBannerVersion}
        compileErrors={compileErrors}
        genericError={genericError}
        rawLogTail={rawLogTail}
        onSwitchToPreview={onSwitchToPreview}
      />

      <div className="min-h-0 flex-1 bg-gemini-surface/30">
        <Textarea
          value={currentCode}
          onChange={(event) =>
            setDraftOverride({
              key: sourceKey,
              value: event.target.value,
            })
          }
          spellCheck={false}
          aria-label="LaTeX source editor"
          className="gemini-scrollbar h-full w-full resize-none rounded-none border-0 bg-transparent p-4 font-mono text-xs leading-6 text-gemini-text shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
      </div>
    </div>
  );
}
