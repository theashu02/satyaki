"use client";

import { useCallback, useMemo, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import type {
  McpConnectionPublic,
  McpConnectorCatalogItem,
} from "@satyaki/types";
import {
  authorizeConnectorInPopup,
  useConnectorsCatalogMetaQuery,
  useConnectorsListQuery,
  useCreateConnectorMutation,
  useDeleteConnectorMutation,
  useRefreshConnectorMutation,
  useUpdateConnectorMutation,
} from "@/hooks/queries/connectors";
import { API_URL } from "@/lib/api";
import { partitionMcpCatalog } from "@/lib/mcp/connectorViews";
import {
  disableConnectorId,
  enableConnectorId,
} from "@/store/composerSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearPendingConnectorProvider } from "@/store/workspaceUiSlice";
import { ConnectedMcpRow, UnconnectedMcpRow } from "./connectorListRow";
import {
  ConnectorSetupForm,
  type ConnectorSetupSubmission,
} from "./connectorSetupForm";

function parseHeadersText(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    const eqIdx = idx >= 0 ? idx : line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (key && val) out[key] = val;
  }
  return out;
}

export function McpConnectorsPanel() {
  const dispatch = useAppDispatch();
  const pendingProviderId = useAppSelector(
    (state) => state.workspaceUi.pendingConnectorProviderId,
  );
  const { data: catalogMeta, isLoading: catalogLoading } =
    useConnectorsCatalogMetaQuery();
  const catalog = useMemo(() => catalogMeta?.catalog ?? [], [catalogMeta]);
  const oauthCallbackUrl =
    catalogMeta?.oauthCallbackUrl ??
    `${API_URL.replace(/\/$/, "")}/api/connectors/oauth/callback`;
  const preconfiguredOAuthProviders = useMemo(
    () => new Set(catalogMeta?.preconfiguredOAuthProviders ?? []),
    [catalogMeta],
  );
  const {
    data: connectors = [],
    isLoading: listLoading,
    refetch: refetchConnectors,
  } = useConnectorsListQuery();

  const createMutation = useCreateConnectorMutation();
  const updateMutation = useUpdateConnectorMutation();
  const refreshMutation = useRefreshConnectorMutation();
  const deleteMutation = useDeleteConnectorMutation();

  const [selectedCatalog, setSelectedCatalog] =
    useState<McpConnectorCatalogItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [oauthBusyId, setOauthBusyId] = useState<string | null>(null);

  const pendingCatalogItem = useMemo(
    () =>
      pendingProviderId
        ? (catalog.find((item) => item.providerId === pendingProviderId) ??
          null)
        : null,
    [catalog, pendingProviderId],
  );
  const activeSetupItem = selectedCatalog ?? pendingCatalogItem;

  const { unconnectedCatalog } = useMemo(
    () => partitionMcpCatalog(catalog, connectors),
    [catalog, connectors],
  );

  const closeSetupForm = useCallback(() => {
    setSelectedCatalog(null);
    if (pendingProviderId) {
      dispatch(clearPendingConnectorProvider());
    }
    setFormError(null);
  }, [dispatch, pendingProviderId]);

  const openProviderSetup = useCallback(
    (item: McpConnectorCatalogItem) => {
      setSelectedCatalog(item);
      if (pendingProviderId) {
        dispatch(clearPendingConnectorProvider());
      }
      setFormError(null);
    },
    [dispatch, pendingProviderId],
  );

  const handleOAuthConnect = useCallback(
    async (connectorId: string) => {
      setFormError(null);
      setOauthBusyId(connectorId);
      try {
        const outcome = await authorizeConnectorInPopup(connectorId);
        await refetchConnectors();
        if (outcome.ok) {
          dispatch(enableConnectorId(connectorId));
        } else if (outcome.error) {
          setFormError(outcome.error);
        }
      } catch (error) {
        setFormError(
          error instanceof Error
            ? error.message
            : "OAuth authorization failed.",
        );
      } finally {
        setOauthBusyId(null);
      }
    },
    [dispatch, refetchConnectors],
  );

  const handleCreateConnector = useCallback(
    async ({
      catalogItem,
      preset,
      name,
      url,
      command,
      args,
      token,
      oauthClientId,
      oauthClientSecret,
      oauthScopes,
      headers,
      env,
    }: ConnectorSetupSubmission) => {
      setFormError(null);

      try {
        const parsedArgs =
          preset.transport === "stdio"
            ? args
                .trim()
                .split(/\s+/)
                .filter(Boolean)
            : undefined;

        const parsedHeaders =
          preset.authMode === "headers" ? parseHeadersText(headers) : undefined;

        const filteredEnv: Record<string, string> = {};
        for (const [k, v] of Object.entries(env)) {
          if (v.trim()) filteredEnv[k] = v.trim();
        }

        if (preset.envKeys) {
          for (const spec of preset.envKeys) {
            if (spec.required && !filteredEnv[spec.key]) {
              setFormError(`${spec.label} is required.`);
              return;
            }
          }
        }

        const hasServerOAuth = preconfiguredOAuthProviders.has(
          catalogItem.providerId,
        );
        if (
          preset.authMode === "oauth" &&
          preset.requiresOAuthClientCredentials &&
          !hasServerOAuth
        ) {
          if (!oauthClientId.trim() || !oauthClientSecret.trim()) {
            setFormError(
              `${catalogItem.name} requires an OAuth Client ID and Client Secret from your Slack App.`,
            );
            return;
          }
        }

        const created = await createMutation.mutateAsync({
          providerId: catalogItem.providerId,
          presetId: preset.id,
          name: name.trim() || preset.label,
          transport: preset.transport,
          authMode: preset.authMode,
          ...(preset.transport === "http" ? { url: url.trim() } : {}),
          ...(preset.transport === "stdio"
            ? { command: command.trim(), args: parsedArgs }
            : {}),
          ...(preset.authMode === "token" && token.trim()
            ? { bearerToken: token.trim() }
            : {}),
          ...(preset.authMode === "oauth" && oauthClientId.trim()
            ? { oauthClientId: oauthClientId.trim() }
            : {}),
          ...(preset.authMode === "oauth" && oauthClientSecret.trim()
            ? { oauthClientSecret: oauthClientSecret.trim() }
            : {}),
          ...(preset.authMode === "oauth" && oauthScopes.trim()
            ? { oauthScopes: oauthScopes.trim() }
            : {}),
          ...(parsedHeaders && Object.keys(parsedHeaders).length > 0
            ? { headers: parsedHeaders }
            : {}),
          ...(Object.keys(filteredEnv).length > 0 ? { env: filteredEnv } : {}),
          enabled: true,
          testOnCreate: preset.authMode !== "oauth",
        });

        dispatch(enableConnectorId(created.id));
        closeSetupForm();

        if (created.authMode === "oauth") {
          await handleOAuthConnect(created.id);
        }
      } catch (error) {
        setFormError(
          error instanceof Error
            ? error.message
            : "Failed to save MCP connector.",
        );
      }
    },
    [
      closeSetupForm,
      createMutation,
      dispatch,
      handleOAuthConnect,
      preconfiguredOAuthProviders,
    ],
  );

  const handleToggleEnabled = useCallback(
    async (connector: McpConnectionPublic) => {
      const nextEnabled = !connector.enabled;
      await updateMutation.mutateAsync({
        id: connector.id,
        patch: { enabled: nextEnabled },
      });
      if (nextEnabled) {
        dispatch(enableConnectorId(connector.id));
      } else {
        dispatch(disableConnectorId(connector.id));
      }
    },
    [dispatch, updateMutation],
  );

  const handleDelete = useCallback(
    async (connectorId: string) => {
      await deleteMutation.mutateAsync(connectorId);
      dispatch(disableConnectorId(connectorId));
    },
    [deleteMutation, dispatch],
  );

  const handleRefresh = useCallback(
    (connectorId: string) => {
      refreshMutation.mutate(connectorId);
    },
    [refreshMutation],
  );

  const isLoading = (listLoading || catalogLoading) &&
    connectors.length === 0 &&
    unconnectedCatalog.length === 0;

  return (
    <div className="space-y-3">
      {formError ? (
        <div className="flex items-start gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{formError}</span>
        </div>
      ) : null}

      {activeSetupItem ? (
        <ConnectorSetupForm
          key={activeSetupItem.providerId}
          catalogItem={activeSetupItem}
          oauthCallbackUrl={oauthCallbackUrl}
          isServerOAuthPreconfigured={preconfiguredOAuthProviders.has(
            activeSetupItem.providerId,
          )}
          isSubmitting={createMutation.isPending}
          onCancel={closeSetupForm}
          onError={setFormError}
          onSubmit={handleCreateConnector}
        />
      ) : isLoading ? (
        <div className="flex items-center justify-center py-8 text-gemini-text-muted">
          <Loader2 className="size-4 animate-spin" />
        </div>
      ) : (
        <div className="space-y-2">
          {connectors.map((connector) => (
            <ConnectedMcpRow
              key={connector.id}
              connector={connector}
              isOauthBusy={oauthBusyId === connector.id}
              isRefreshing={
                refreshMutation.isPending &&
                refreshMutation.variables === connector.id
              }
              isDeleting={deleteMutation.isPending}
              onOAuth={(id) => void handleOAuthConnect(id)}
              onRefresh={handleRefresh}
              onDelete={(id) => void handleDelete(id)}
              onToggleEnabled={(conn) => void handleToggleEnabled(conn)}
            />
          ))}

          {unconnectedCatalog.map((item) => (
            <UnconnectedMcpRow
              key={item.providerId}
              item={item}
              onConnect={openProviderSetup}
            />
          ))}
        </div>
      )}
    </div>
  );
}
