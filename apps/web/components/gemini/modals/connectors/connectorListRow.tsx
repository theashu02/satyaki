"use client";

import { memo, useState } from "react";
import {
  ExternalLink,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Trash2,
  Wrench,
} from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Switch } from "@repo/ui/switch";
import { cn } from "@repo/ui/utils";
import type {
  McpConnectionPublic,
  McpConnectorCatalogItem,
} from "@satyaki/types";
import {
  formatConnectorSubtitle,
  getConnectorStatusPresentation,
} from "@/lib/mcp/connectorViews";
import { McpProviderTile } from "../../shared/mcpProviderIcon";

interface ConnectedMcpRowProps {
  connector: McpConnectionPublic;
  isOauthBusy: boolean;
  isRefreshing: boolean;
  isBusy: boolean;
  onOAuth: (connectorId: string) => void;
  onRefresh: (connectorId: string) => void;
  onDelete: (connectorId: string) => void;
  onToggleEnabled: (connector: McpConnectionPublic) => void;
}

export const ConnectedMcpRow = memo(function ConnectedMcpRow({
  connector,
  isOauthBusy,
  isRefreshing,
  isBusy,
  onOAuth,
  onRefresh,
  onDelete,
  onToggleEnabled,
}: ConnectedMcpRowProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const statusMeta = getConnectorStatusPresentation(connector.status);
  const subtitle = formatConnectorSubtitle(connector);

  return (
    <div className="rounded-xl px-2 py-2 transition-colors duration-150 hover:bg-gemini-surface-hover/55 motion-reduce:transition-none">
      <div className="flex items-center gap-3">
        <McpProviderTile
          providerId={connector.providerId}
          statusDotClass={statusMeta.dotClass}
        />

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-gemini-text">
            {connector.name}
          </p>
          <p className="truncate text-xs text-gemini-text-subtle">
            {subtitle}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {connector.authMode === "oauth" &&
          connector.status !== "connected" ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={isOauthBusy || isBusy}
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

          <Switch
            checked={connector.enabled}
            disabled={isBusy}
            onCheckedChange={() => onToggleEnabled(connector)}
            aria-label={`Toggle ${connector.name}`}
          />

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={isBusy}
                  aria-label={`Manage ${connector.name}`}
                  className="rounded-full text-gemini-text-muted hover:text-gemini-text"
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              sideOffset={4}
              className="w-44 rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated p-1"
            >
              <DropdownMenuItem
                disabled={isRefreshing}
                onClick={() => onRefresh(connector.id)}
                className="rounded-xl text-xs"
              >
                <RefreshCw
                  className={cn("size-3.5", isRefreshing && "animate-spin")}
                />
                <span>Refresh tools</span>
              </DropdownMenuItem>

              {connector.authMode === "oauth" &&
              connector.status === "connected" ? (
                <DropdownMenuItem
                  disabled={isOauthBusy || isBusy}
                  onClick={() => onOAuth(connector.id)}
                  className="rounded-xl text-xs"
                >
                  <ExternalLink className="size-3.5" />
                  <span>Re-authorize</span>
                </DropdownMenuItem>
              ) : null}

              {connector.tools.length > 0 ? (
                <DropdownMenuItem
                  onClick={() => setToolsOpen((prev) => !prev)}
                  className="rounded-xl text-xs"
                >
                  <Wrench className="size-3.5" />
                  <span>
                    {toolsOpen
                      ? "Hide tools"
                      : `View tools (${connector.toolCount})`}
                  </span>
                </DropdownMenuItem>
              ) : null}

              <DropdownMenuSeparator className="my-1 bg-gemini-border/60" />

              <DropdownMenuItem
                variant="destructive"
                onClick={() => onDelete(connector.id)}
                className="rounded-xl text-xs"
              >
                <Trash2 className="size-3.5" />
                <span>Remove</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {connector.lastError ? (
        <p className="mt-1.5 line-clamp-2 pl-13 text-xs text-destructive">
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
    <Button
      type="button"
      variant="ghost"
      onClick={() => onConnect(item)}
      className="h-auto w-full justify-start gap-3 rounded-xl px-2 py-2 text-left font-normal transition-colors duration-150 hover:bg-gemini-surface-hover/70 dark:hover:bg-gemini-surface-hover/70 motion-reduce:transition-none"
    >
      <McpProviderTile providerId={item.providerId} />

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-gemini-text">
          {item.name}
        </span>
        <span className="block truncate text-xs text-gemini-text-subtle">
          {item.description}
        </span>
      </span>

      <Plus
        aria-hidden="true"
        className="size-4 shrink-0 text-gemini-text-muted transition-colors duration-150 group-hover/button:text-gemini-text motion-reduce:transition-none"
      />
    </Button>
  );
});
