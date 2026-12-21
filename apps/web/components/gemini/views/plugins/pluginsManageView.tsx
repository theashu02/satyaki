"use client";

import { Plug } from "lucide-react";
import { Button } from "@repo/ui/button";
import type { McpConnectionPublic } from "@satyaki/types";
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
    <div className="space-y-4 pt-2">
      <div className="flex items-center justify-between gap-3 px-2">
        <div>
          <h2 className="text-[18px] font-medium leading-6 text-gemini-text">
            Connected plugins
          </h2>
          <p className="mt-0.5 text-sm text-gemini-text-subtle">
            Enable, refresh, re-authorize, or remove connected MCP servers.
          </p>
        </div>
      </div>

      {connectors.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gemini-border px-6 py-12 text-center">
          <Plug className="mb-2 size-5 text-gemini-text-subtle" />
          <p className="text-sm font-medium text-gemini-text">
            No plugins connected yet
          </p>
          <p className="mt-1 max-w-sm text-sm text-gemini-text-subtle">
            Browse the directory to connect Notion, Slack, GitHub, Linear,
            Figma, databases, or a custom MCP server.
          </p>
          <Button
            type="button"
            onClick={onBrowseDirectory}
            className="mt-4 h-9 rounded-full bg-button-primary px-4 text-sm font-normal text-button-primary-foreground hover:bg-button-primary/90"
          >
            Browse plugins
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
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
