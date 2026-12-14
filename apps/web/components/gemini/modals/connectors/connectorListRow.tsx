"use client";

import { memo, useState } from "react";
import {
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Switch } from "@repo/ui/switch";
import { cn } from "@repo/ui/utils";
import type {
  McpConnectionPublic,
  McpConnectorCatalogItem,
} from "@satyaki/types";
import { getConnectorStatusPresentation } from "@/lib/mcp/connectorViews";
import { renderProviderIcon } from "../../shared/mcpProviderIcon";

interface ConnectedMcpRowProps {
  connector: McpConnectionPublic;
  isOauthBusy: boolean;
  isRefreshing: boolean;
  isDeleting: boolean;
  onOAuth: (connectorId: string) => void;
  onRefresh: (connectorId: string) => void;
  onDelete: (connectorId: string) => void;
  onToggleEnabled: (connector: McpConnectionPublic) => void;
}

export const ConnectedMcpRow = memo(function ConnectedMcpRow({
  connector,
  isOauthBusy,
  isRefreshing,
  isDeleting,
  onOAuth,
  onRefresh,
  onDelete,
  onToggleEnabled,
}: ConnectedMcpRowProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const statusMeta = getConnectorStatusPresentation(connector.status);

  return (
    <div className="rounded-2xl border border-gemini-border/75 bg-gemini-surface/55 px-3.5 py-3 transition-colors duration-150 hover:border-gemini-border motion-reduce:transition-none">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-gemini-surface-elevated text-gemini-accent">
            {renderProviderIcon(connector.providerId, "size-4")}
            <span
              aria-hidden="true"
              className={cn(
                "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-gemini-surface",
                statusMeta.dotClass,
              )}
            />
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-medium text-gemini-text">
                {connector.name}
              </p>
              <span
                className={cn(
                  "shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-medium",
                  statusMeta.badgeTone,
                )}
              >
                {statusMeta.label}
              </span>
            </div>

            <div className="mt-0.5 flex items-center gap-2 text-xs text-gemini-text-subtle">
              {connector.tools.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setToolsOpen((prev) => !prev)}
                  className="cursor-pointer text-xs text-gemini-text-subtle transition-colors hover:text-gemini-text"
                >
                  {connector.toolCount} tools {toolsOpen ? "· Hide" : ""}
                </button>
              ) : (
                <span>
                  {connector.toolCount > 0
                    ? `${connector.toolCount} tools`
                    : connector.transport === "http"
                      ? "Remote MCP"
                      : "Local MCP"}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {connector.authMode === "oauth" &&
          connector.status !== "connected" ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={isOauthBusy}
              onClick={() => onOAuth(connector.id)}
              className="rounded-full"
            >
              {isOauthBusy ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <ExternalLink className="size-3" />
              )}
              <span>Authorize</span>
            </Button>
          ) : null}

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={isRefreshing}
            onClick={() => onRefresh(connector.id)}
            aria-label={`Refresh ${connector.name}`}
            className="rounded-full text-gemini-text-muted hover:text-gemini-text"
          >
            <RefreshCw
              className={cn("size-3.5", isRefreshing && "animate-spin")}
            />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={isDeleting}
            onClick={() => onDelete(connector.id)}
            aria-label={`Remove ${connector.name}`}
            className="rounded-full text-gemini-text-muted hover:text-destructive"
          >
            <Trash2 className="size-3.5" />
          </Button>

          <Switch
            checked={connector.enabled}
            onCheckedChange={() => onToggleEnabled(connector)}
            aria-label={`Toggle ${connector.name}`}
          />
        </div>
      </div>

      {connector.lastError ? (
        <p className="mt-2 truncate text-xs text-destructive">
          {connector.lastError}
        </p>
      ) : null}

      {toolsOpen && connector.tools.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-gemini-border/50 pt-2.5">
          {connector.tools.map((tool) => (
            <Badge
              key={tool.publicName}
              variant="outline"
              title={tool.description}
              className="border-gemini-border bg-gemini-bg font-mono text-[10.5px] font-normal text-gemini-text-muted"
            >
              {tool.name}
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );
});

interface UnconnectedMcpRowProps {
  item: McpConnectorCatalogItem;
  onConnect: (item: McpConnectorCatalogItem) => void;
}

export const UnconnectedMcpRow = memo(function UnconnectedMcpRow({
  item,
  onConnect,
}: UnconnectedMcpRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-gemini-border/60 bg-gemini-bg/45 px-3.5 py-3 transition-colors duration-150 hover:border-gemini-border hover:bg-gemini-surface/40 motion-reduce:transition-none">
      <div className="flex min-w-0 items-center gap-3">
        <span className="relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-gemini-surface text-gemini-text-muted">
          {renderProviderIcon(item.providerId, "size-4")}
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-gemini-text-subtle/50 ring-2 ring-gemini-surface-elevated"
          />
        </span>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium text-gemini-text">
              {item.name}
            </p>
            <span className="shrink-0 rounded-full border border-gemini-border/70 bg-gemini-surface/70 px-2 py-0.5 text-[10.5px] font-medium text-gemini-text-subtle">
              Not connected
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-gemini-text-subtle">
            {item.description}
          </p>
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={() => onConnect(item)}
        className="shrink-0 gap-1 rounded-full border-gemini-border/80 bg-gemini-surface-elevated px-3 text-xs font-medium text-gemini-text hover:border-gemini-accent/50 hover:text-gemini-accent"
      >
        <Plus className="size-3.5" />
        <span>Connect</span>
      </Button>
    </div>
  );
});
