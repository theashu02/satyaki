"use client";

import { memo } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, Loader2, Plug } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@repo/ui/collapsible";
import { cn } from "@repo/ui/utils";
import type { McpToolCallEvent } from "@satyaki/types";
import { renderProviderIcon } from "../shared/mcpProviderIcon";

export interface McpToolCardProps {
  calls: readonly McpToolCallEvent[];
  className?: string;
}

const STATUS_META = {
  calling: { Icon: Loader2, className: "text-gemini-accent", iconClass: "size-3 animate-spin" },
  error: { Icon: AlertCircle, className: "text-destructive", iconClass: "size-3" },
  done: { Icon: CheckCircle2, className: "text-emerald-500", iconClass: "size-3" },
} as const;

export const McpToolCard = memo(function McpToolCard({ calls, className }: McpToolCardProps) {
  if (calls.length === 0) return null;

  let calling = 0;
  let errors = 0;
  let done = 0;
  const connectors = new Set<string>();
  for (const call of calls) {
    if (call.status === "calling") calling += 1;
    else if (call.status === "error") errors += 1;
    else done += 1;
    connectors.add(call.connectorName);
  }

  const allFailed = calling === 0 && errors > 0 && done === 0;
  const HeaderIcon = calling > 0 ? Loader2 : allFailed ? AlertCircle : Plug;
  const summary =
    calling > 0
      ? `Running ${calling} MCP tool${calling === 1 ? "" : "s"}...`
      : allFailed
        ? `MCP tool call failed (${errors})`
        : `Used ${calls.length} MCP tool${calls.length === 1 ? "" : "s"}`;

  return (
    <Collapsible
      defaultOpen
      className={cn(
        "border-gemini-border bg-gemini-surface/75 mb-3 overflow-hidden rounded-2xl border",
        className,
      )}
    >
      <CollapsibleTrigger className="group hover:bg-gemini-surface-hover/60 flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="bg-gemini-surface-elevated text-gemini-accent flex size-7 shrink-0 items-center justify-center rounded-xl">
            <HeaderIcon
              className={cn(
                "size-4",
                calling > 0 && "animate-spin",
                allFailed && "text-destructive",
              )}
            />
          </span>
          <div className="min-w-0">
            <p className="text-gemini-text truncate text-xs font-medium">{summary}</p>
            <p className="text-gemini-text-muted truncate text-[11px]">
              {[...connectors].join(" · ")}
            </p>
          </div>
        </div>
        <ChevronDown className="text-gemini-text-muted size-4 shrink-0 transition-transform group-data-panel-open:rotate-180" />
      </CollapsibleTrigger>

      <CollapsibleContent className="divide-gemini-border/70 border-gemini-border/70 divide-y border-t px-4 py-1.5">
        {calls.map((call) => {
          const { Icon, className: statusClass, iconClass } = STATUS_META[call.status];
          const statusLabel =
            call.status === "calling"
              ? "Running"
              : call.status === "error"
                ? "Error"
                : call.durationMs !== undefined
                  ? `${call.durationMs}ms`
                  : "Done";
          return (
            <div key={call.callId} className="space-y-1 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-gemini-text-muted">
                    {renderProviderIcon(call.providerId, "size-3.5")}
                  </span>
                  <span className="text-gemini-text truncate text-xs font-medium">
                    {call.connectorName}
                  </span>
                  <Badge
                    variant="secondary"
                    className="text-gemini-text-muted h-5 px-2 font-mono text-[10.5px] font-normal"
                  >
                    {call.toolName}
                  </Badge>
                </div>
                <span
                  className={cn("inline-flex shrink-0 items-center gap-1 text-[11px]", statusClass)}
                >
                  <Icon className={iconClass} />
                  {statusLabel}
                </span>
              </div>

              {call.args && Object.keys(call.args).length > 0 ? (
                <p className="text-gemini-text-subtle truncate font-mono text-[11px]">
                  args: {JSON.stringify(call.args)}
                </p>
              ) : null}

              {call.error ? (
                <p className="text-destructive text-xs">{call.error}</p>
              ) : call.resultPreview ? (
                <p className="text-gemini-text-muted line-clamp-2 font-mono text-[11px]">
                  {call.resultPreview}
                </p>
              ) : null}
            </div>
          );
        })}
      </CollapsibleContent>
    </Collapsible>
  );
});
