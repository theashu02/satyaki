"use client";

import { memo } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, Loader2, Plug } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@repo/ui/collapsible";
import { cn } from "@repo/ui/utils";
import type { McpToolCallEvent } from "@satyaki/types";
import { MCP_TOOL_CARD_STYLES as s } from "@/css/chat.styles";
import { renderProviderIcon } from "../shared/mcpProviderIcon";

export interface McpToolCardProps {
  calls: readonly McpToolCallEvent[];
  className?: string;
}

const STATUS_META = {
  calling: { Icon: Loader2, className: s.statusCalling, iconClass: s.statusCallingIcon },
  error: { Icon: AlertCircle, className: s.statusError, iconClass: s.statusIcon },
  done: { Icon: CheckCircle2, className: s.statusDone, iconClass: s.statusIcon },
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
    <Collapsible defaultOpen className={cn(s.root, className)}>
      <CollapsibleTrigger className={s.trigger}>
        <div className={s.headerLead}>
          <span className={s.headerIconWrap}>
            <HeaderIcon
              className={cn(
                s.headerIcon,
                calling > 0 && s.headerIconSpin,
                allFailed && s.headerIconError,
              )}
            />
          </span>
          <div className={s.headerTextWrap}>
            <p className={s.summary}>{summary}</p>
            <p className={s.connectors}>{[...connectors].join(" · ")}</p>
          </div>
        </div>
        <ChevronDown className={s.chevron} />
      </CollapsibleTrigger>

      <CollapsibleContent className={s.content}>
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
            <div key={call.callId} className={s.row}>
              <div className={s.rowTop}>
                <div className={s.rowLead}>
                  <span className={s.providerIconWrap}>
                    {renderProviderIcon(call.providerId, "size-3.5")}
                  </span>
                  <span className={s.connectorName}>{call.connectorName}</span>
                  <Badge variant="secondary" className={s.toolBadge}>
                    {call.toolName}
                  </Badge>
                </div>
                <span className={cn(s.statusBase, statusClass)}>
                  <Icon className={iconClass} />
                  {statusLabel}
                </span>
              </div>

              {call.args && Object.keys(call.args).length > 0 ? (
                <p className={s.args}>args: {JSON.stringify(call.args)}</p>
              ) : null}

              {call.error ? (
                <p className={s.error}>{call.error}</p>
              ) : call.resultPreview ? (
                <p className={s.preview}>{call.resultPreview}</p>
              ) : null}
            </div>
          );
        })}
      </CollapsibleContent>
    </Collapsible>
  );
});
