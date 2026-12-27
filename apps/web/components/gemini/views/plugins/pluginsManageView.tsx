"use client";

import { Plug } from "lucide-react";
import { Button } from "@repo/ui/button";
import type { McpConnectionPublic } from "@satyaki/types";
import { PLUGINS_MANAGE_VIEW_STYLES } from "@/css/views.styles";
import { ConnectedMcpRow } from "../../modals/connectors";

interface PluginsManageViewProps {
  connectors: readonly McpConnectionPublic[];
  oauthBusyId: string | null;
  refreshingConnectorId: string | null;
  busyConnectorIds: ReadonlySet<string>;
  onOAuth: (connectorId: string) => void;
  onRefresh: (connectorId: string) => void;
  onDelete: (connectorId: string) => void;
  onToggleEnabled: (connector: McpConnectionPublic) => void;
  onBrowseDirectory: () => void;
}

export function PluginsManageView({
  connectors,
  oauthBusyId,
  refreshingConnectorId,
  busyConnectorIds,
  onOAuth,
  onRefresh,
  onDelete,
  onToggleEnabled,
  onBrowseDirectory,
}: PluginsManageViewProps) {
  return (
    <div className={PLUGINS_MANAGE_VIEW_STYLES.root}>
      <div className={PLUGINS_MANAGE_VIEW_STYLES.header}>
        <div>
          <h2 className={PLUGINS_MANAGE_VIEW_STYLES.title}>Connected plugins</h2>
          <p className={PLUGINS_MANAGE_VIEW_STYLES.subtitle}>
            Enable, refresh, re-authorize, or remove connected MCP servers.
          </p>
        </div>
      </div>

      {connectors.length === 0 ? (
        <div className={PLUGINS_MANAGE_VIEW_STYLES.emptyCard}>
          <Plug className={PLUGINS_MANAGE_VIEW_STYLES.emptyIcon} />
          <p className={PLUGINS_MANAGE_VIEW_STYLES.emptyTitle}>No plugins connected yet</p>
          <p className={PLUGINS_MANAGE_VIEW_STYLES.emptyDesc}>
            Browse the directory to connect Notion, Slack, GitHub, Linear, Figma, databases, or a
            custom MCP server.
          </p>
          <Button
            onClick={onBrowseDirectory}
            className={PLUGINS_MANAGE_VIEW_STYLES.browseBtn}
          >
            Browse plugins
          </Button>
        </div>
      ) : (
        <div className={PLUGINS_MANAGE_VIEW_STYLES.grid}>
          {connectors.map((connector) => (
            <ConnectedMcpRow
              key={connector.id}
              connector={connector}
              isOauthBusy={oauthBusyId === connector.id}
              isRefreshing={refreshingConnectorId === connector.id}
              isBusy={busyConnectorIds.has(connector.id)}
              onOAuth={onOAuth}
              onRefresh={onRefresh}
              onDelete={onDelete}
              onToggleEnabled={onToggleEnabled}
            />
          ))}
        </div>
      )}
    </div>
  );
}
