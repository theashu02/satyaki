"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@repo/ui/button";
import type { PdfCompileError } from "@satyaki/types";

interface LatexCompileFeedbackProps {
  compiledBannerVersion: number | null;
  compileErrors: readonly PdfCompileError[];
  genericError: string | null;
  rawLogTail: string;
  onSwitchToPreview: () => void;
}

export function LatexCompileFeedback({
  compiledBannerVersion,
  compileErrors,
  genericError,
  rawLogTail,
  onSwitchToPreview,
}: LatexCompileFeedbackProps) {
  const [showRawLog, setShowRawLog] = useState(false);

  return (
    <>
      {compiledBannerVersion !== null ? (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-gemini-border bg-gemini-surface px-3.5 py-2 text-xs text-gemini-text">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-gemini-success" />
            <span>Compiled v{compiledBannerVersion} successfully.</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onSwitchToPreview}
            className="h-6 rounded-md px-2 text-xs font-medium text-gemini-accent"
          >
            View Preview
          </Button>
        </div>
      ) : null}

      {compileErrors.length > 0 || genericError ? (
        <div className="shrink-0 space-y-2 border-b border-destructive/25 bg-destructive/5 px-3.5 py-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-destructive">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>LaTeX compilation error</span>
            </span>
            {rawLogTail ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setShowRawLog((prev) => !prev)}
                className="h-6 rounded-md px-2 text-[11px] text-gemini-text-muted"
              >
                {showRawLog ? "Hide log" : "View log"}
              </Button>
            ) : null}
          </div>

          {genericError ? (
            <p className="text-gemini-text-muted">{genericError}</p>
          ) : null}

          {compileErrors.map((err, idx) => (
            <div
              key={`${err.line ?? "x"}-${idx}`}
              className="rounded-md border border-destructive/20 bg-gemini-bg/80 p-2 font-mono text-[11px]"
            >
              <p className="font-sans font-medium text-destructive">
                {err.line !== null ? `Line ${err.line}: ` : ""}
                {err.message}
              </p>
              {err.context ? (
                <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-[11px] leading-relaxed text-gemini-text-muted">
                  {err.context}
                </pre>
              ) : null}
            </div>
          ))}

          {showRawLog && rawLogTail ? (
            <pre className="max-h-36 overflow-auto rounded-md border border-gemini-border bg-gemini-bg p-2 font-mono text-[11px] leading-relaxed text-gemini-text-muted">
              {rawLogTail}
            </pre>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
