"use client";

import { memo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Database,
  FileText,
  GitBranch,
  Hash,
  Layers,
  Loader2,
  PenTool,
  Plug,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { cn } from "@repo/ui/utils";
import type { McpProviderId, McpToolCallEvent } from "@satyaki/types";

export function renderProviderIcon(
  providerId: McpProviderId,
  className = "size-4",
) {
  switch (providerId) {
    case "database":
      return <Database className={className} />;
    case "notion":
      return <FileText className={className} />;
    case "linear":
      return <Layers className={className} />;
    case "slack":
      return <Hash className={className} />;
    case "figma":
      return <PenTool className={className} />;
    case "github":
      return <GitBranch className={className} />;
    case "custom":
      return <Plug className={className} />;
  }
}

interface McpToolCardProps {
  calls: readonly McpToolCallEvent[];
  className?: string;
}

export const McpToolCard = memo(function McpToolCard({
  calls,
  className,
}: McpToolCardProps) {
  const [expanded, setExpanded] = useState(true);

  if (calls.length === 0) return null;

  const callingCount = calls.filter((c) => c.status === "calling").length;
  const errorCount = calls.filter((c) => c.status === "error").length;
  const doneCount = calls.filter((c) => c.status === "done").length;

  const summaryText =
    callingCount > 0
      ? `Running ${callingCount} MCP tool${callingCount === 1 ? "" : "s"}...`
      : errorCount > 0 && doneCount === 0
        ? `MCP tool call failed (${errorCount})`
        : `Used ${calls.length} MCP tool${calls.length === 1 ? "" : "s"}`;

  return (
    <div
      className={cn(
        "mb-3 overflow-hidden rounded-2xl border border-gemini-border bg-gemini-surface/75",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-gemini-surface-hover/60"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-xl bg-gemini-surface-elevated text-gemini-accent">
            {callingCount > 0 ? (
              <Loader2 className="size-4 animate-spin" />
            ) : errorCount > 0 && doneCount === 0 ? (
              <AlertCircle className="size-4 text-destructive" />
            ) : (
              <Plug className="size-4" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-gemini-text">
              {summaryText}
            </p>
            <p className="truncate text-[11px] text-gemini-text-muted">
              {Array.from(new Set(calls.map((c) => c.connectorName))).join(" · ")}
            </p>
          </div>
        </div>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-gemini-text-muted transition-transform",
            expanded && "rotate-180",
          )}
        />
      </button>

      {expanded ? (
        <div className="divide-y divide-gemini-border/70 border-t border-gemini-border/70 px-4 py-1.5">
          {calls.map((call) => (
            <div key={call.callId} className="space-y-1 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-gemini-text-muted">
                    {renderProviderIcon(call.providerId, "size-3.5")}
                  </span>
                  <span className="truncate text-xs font-medium text-gemini-text">
                    {call.connectorName}
                  </span>
                  <Badge
                    variant="secondary"
                    className="h-5 px-2 font-mono text-[10.5px] font-normal text-gemini-text-muted"
                  >
                    {call.toolName}
                  </Badge>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 text-[11px]">
                  {call.status === "calling" ? (
                    <span className="inline-flex items-center gap-1 text-gemini-accent">
                      <Loader2 className="size-3 animate-spin" />
                      <span>Running</span>
                    </span>
                  ) : call.status === "error" ? (
                    <span className="inline-flex items-center gap-1 text-destructive">
                      <AlertCircle className="size-3" />
                      <span>Error</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-500">
                      <CheckCircle2 className="size-3" />
                      <span>
                        {call.durationMs !== undefined
                          ? `${call.durationMs}ms`
                          : "Done"}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {call.args && Object.keys(call.args).length > 0 ? (
                <p className="truncate font-mono text-[11px] text-gemini-text-subtle">
                  args: {JSON.stringify(call.args)}
                </p>
              ) : null}

              {call.error ? (
                <p className="text-xs text-destructive">{call.error}</p>
              ) : call.resultPreview ? (
                <p className="line-clamp-2 font-mono text-[11px] text-gemini-text-muted">
                  {call.resultPreview}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
});
