"use client";

import { memo } from "react";
import { Switch } from "@repo/ui/switch";
import { cn } from "@repo/ui/utils";
import type { McpConnectionPublic } from "@satyaki/types";
import { getConnectorStatusPresentation } from "@/lib/mcp/connectorViews";
import { renderProviderIcon } from "../shared/mcpProviderIcon";

interface ConnectorPickerItemProps {
  connector: McpConnectionPublic;
  active: boolean;
  onToggle: (connectorId: string, nextActive: boolean) => void;
}

export const ConnectorPickerItem = memo(function ConnectorPickerItem({
  connector,
  active,
  onToggle,
}: ConnectorPickerItemProps) {
  const statusMeta = getConnectorStatusPresentation(connector.status);

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2.5 rounded-2xl px-2.5 py-2 transition-colors duration-150 motion-reduce:transition-none",
        active
          ? "bg-gemini-surface-active/45"
          : "hover:bg-gemini-surface-hover/80",
      )}
    >
      <button
        type="button"
        onClick={() => onToggle(connector.id, !active)}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
      >
        <span className="relative flex size-7 shrink-0 items-center justify-center rounded-xl bg-gemini-surface text-gemini-accent">
          {renderProviderIcon(connector.providerId, "size-3.5")}
          <span
            aria-hidden="true"
            className={cn(
              "absolute -bottom-0.5 -right-0.5 size-2 rounded-full ring-2 ring-gemini-surface-elevated",
              statusMeta.dotClass,
            )}
          />
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium text-gemini-text">
            {connector.name}
          </span>
          <span className="block truncate text-[11px] text-gemini-text-subtle">
            {statusMeta.label}
            {connector.toolCount > 0 ? ` · ${connector.toolCount} tools` : ""}
          </span>
        </span>
      </button>

      <Switch
        checked={active}
        onCheckedChange={(checked) => onToggle(connector.id, checked)}
        aria-label={`Toggle ${connector.name}`}
      />
    </div>
  );
});
