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
import { CONNECTOR_LIST_ROW_STYLES } from "@/css/modals.styles";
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
    <div className={CONNECTOR_LIST_ROW_STYLES.connectedRoot}>
      <div className={CONNECTOR_LIST_ROW_STYLES.connectedMain}>
        <McpProviderTile
          providerId={connector.providerId}
          statusDotClass={statusMeta.dotClass}
        />

        <div className={CONNECTOR_LIST_ROW_STYLES.textWrap}>
          <p className={CONNECTOR_LIST_ROW_STYLES.title}>
            {connector.name}
          </p>
          <p className={CONNECTOR_LIST_ROW_STYLES.subtitle}>
            {subtitle}
          </p>
        </div>

        <div className={CONNECTOR_LIST_ROW_STYLES.actions}>
          {connector.authMode === "oauth" &&
          connector.status !== "connected" ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={isOauthBusy || isBusy}
              onClick={() => onOAuth(connector.id)}
              className={CONNECTOR_LIST_ROW_STYLES.authBtn}
            >
              {isOauthBusy ? (
                <Loader2 className={CONNECTOR_LIST_ROW_STYLES.authSpinner} />
              ) : (
                <ExternalLink className={CONNECTOR_LIST_ROW_STYLES.authIcon} />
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
                  className={CONNECTOR_LIST_ROW_STYLES.menuBtn}
                >
                  <MoreHorizontal className={CONNECTOR_LIST_ROW_STYLES.moreIcon} />
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              sideOffset={4}
              className={CONNECTOR_LIST_ROW_STYLES.menuContent}
            >
              <DropdownMenuItem
                disabled={isRefreshing}
                onClick={() => onRefresh(connector.id)}
                className={CONNECTOR_LIST_ROW_STYLES.menuItem}
              >
                <RefreshCw
                  className={cn(
                    CONNECTOR_LIST_ROW_STYLES.menuIcon,
                    isRefreshing && CONNECTOR_LIST_ROW_STYLES.menuIconSpin,
                  )}
                />
                <span>Refresh tools</span>
              </DropdownMenuItem>

              {connector.authMode === "oauth" &&
              connector.status === "connected" ? (
                <DropdownMenuItem
                  disabled={isOauthBusy || isBusy}
                  onClick={() => onOAuth(connector.id)}
                  className={CONNECTOR_LIST_ROW_STYLES.menuItem}
                >
                  <ExternalLink className={CONNECTOR_LIST_ROW_STYLES.menuIcon} />
                  <span>Re-authorize</span>
                </DropdownMenuItem>
              ) : null}

              {connector.tools.length > 0 ? (
                <DropdownMenuItem
                  onClick={() => setToolsOpen((prev) => !prev)}
                  className={CONNECTOR_LIST_ROW_STYLES.menuItem}
                >
                  <Wrench className={CONNECTOR_LIST_ROW_STYLES.menuIcon} />
                  <span>
                    {toolsOpen
                      ? "Hide tools"
                      : `View tools (${connector.toolCount})`}
                  </span>
                </DropdownMenuItem>
              ) : null}

              <DropdownMenuSeparator className={CONNECTOR_LIST_ROW_STYLES.menuSeparator} />

              <DropdownMenuItem
                variant="destructive"
                onClick={() => onDelete(connector.id)}
                className={CONNECTOR_LIST_ROW_STYLES.menuItem}
              >
                <Trash2 className={CONNECTOR_LIST_ROW_STYLES.menuIcon} />
                <span>Remove</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {connector.lastError ? (
        <p className={CONNECTOR_LIST_ROW_STYLES.errorText}>
          {connector.lastError}
        </p>
      ) : null}

      {toolsOpen && connector.tools.length > 0 ? (
        <div className={CONNECTOR_LIST_ROW_STYLES.toolsWrap}>
          {connector.tools.map((tool) => (
            <Badge
              key={tool.publicName}
              variant="outline"
              title={tool.description}
              className={CONNECTOR_LIST_ROW_STYLES.toolBadge}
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
      className={CONNECTOR_LIST_ROW_STYLES.unconnectedBtn}
    >
      <McpProviderTile providerId={item.providerId} />

      <span className={CONNECTOR_LIST_ROW_STYLES.textWrap}>
        <span className={CONNECTOR_LIST_ROW_STYLES.unconnectedTitle}>
          {item.name}
        </span>
        <span className={CONNECTOR_LIST_ROW_STYLES.unconnectedDesc}>
          {item.description}
        </span>
      </span>

      <Plus
        aria-hidden="true"
        className={CONNECTOR_LIST_ROW_STYLES.plusIcon}
      />
    </Button>
  );
});
