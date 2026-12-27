"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  McpConnectionPublic,
  McpConnectorCatalogItem,
  McpProviderId,
} from "@satyaki/types";
import {
  authorizeConnectorInPopup,
  useConnectorsCatalogMetaQuery,
  useConnectorsListQuery,
  useCreateConnectorMutation,
  useDeleteConnectorMutation,
  useRefreshConnectorMutation,
  useUpdateConnectorMutation,
} from "@/hooks/queries";
import { API_URL } from "@/lib/api";
import {
  buildConnectorCreatePayload,
  groupCatalogBySections,
  type ConnectorDirectorySectionId,
} from "@/lib/mcp/connectorViews";
import {
  clearPendingConnectorProvider,
  disableConnectorId,
  enableConnectorId,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import type { ConnectorSetupSubmission } from "@/components/gemini/modals/connectors/connectorSetupForm";

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

const EMPTY_CONNECTORS: McpConnectionPublic[] = [];

export function useMcpConnectorsController() {
  const dispatch = useAppDispatch();
  const pendingProviderId = useAppSelector(
    (state) => state.workspaceUi.pendingConnectorProviderId,
  );

  const {
    data: catalogMeta,
    isPending: catalogLoading,
    error: catalogError,
    refetch: refetchCatalog,
  } = useConnectorsCatalogMetaQuery();
  const {
    data: connectorsData,
    isPending: listLoading,
    error: connectorsError,
    refetch: refetchConnectors,
  } = useConnectorsListQuery();
  const connectors = connectorsData ?? EMPTY_CONNECTORS;

  const createMutation = useCreateConnectorMutation();
  const updateMutation = useUpdateConnectorMutation();
  const refreshMutation = useRefreshConnectorMutation();
  const deleteMutation = useDeleteConnectorMutation();

  const [selectedCatalog, setSelectedCatalog] =
    useState<McpConnectorCatalogItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [oauthBusyId, setOauthBusyId] = useState<string | null>(null);
  const [oauthBusyProviderId, setOauthBusyProviderId] =
    useState<McpProviderId | null>(null);
  const [busyConnectorIds, setBusyConnectorIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [focusedSectionId, setFocusedSectionId] = useState<
    ConnectorDirectorySectionId | "connected" | null
  >(null);

  const deferredQuery = useDeferredValue(searchQuery);
  const isMountedRef = useRef(true);
  const oauthAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      oauthAbortRef.current?.abort();
      oauthAbortRef.current = null;
    };
  }, []);

  const catalog = useMemo(() => catalogMeta?.catalog ?? [], [catalogMeta]);
  const oauthCallbackUrl =
    catalogMeta?.oauthCallbackUrl ??
    `${API_URL}/api/connectors/oauth/callback`;
  const preconfiguredOAuthProviders = useMemo(
    () => new Set(catalogMeta?.preconfiguredOAuthProviders ?? []),
    [catalogMeta],
  );

  const pendingCatalogItem = useMemo(
    () =>
      pendingProviderId
        ? (catalog.find((item) => item.providerId === pendingProviderId) ??
          null)
        : null,
    [catalog, pendingProviderId],
  );
  const activeSetupItem = selectedCatalog ?? pendingCatalogItem;

  const directorySections = useMemo(
    () =>
      groupCatalogBySections(catalog, connectors, {
        query: deferredQuery,
      }),
    [catalog, connectors, deferredQuery],
  );

  const filteredConnectors = useMemo(() => {
    const query = deferredQuery.trim().toLowerCase();
    if (!query) return connectors;
    return connectors.filter(
      (connector) =>
        connector.name.toLowerCase().includes(query) ||
        connector.providerId.toLowerCase().includes(query),
    );
  }, [connectors, deferredQuery]);

  const clearPendingProviderIfNeeded = useCallback(() => {
    if (pendingProviderId) {
      dispatch(clearPendingConnectorProvider());
    }
  }, [dispatch, pendingProviderId]);

  const updateConnectorBusy = useCallback(
    (connectorId: string, isBusy: boolean) => {
      setBusyConnectorIds((current) => {
        if (current.has(connectorId) === isBusy) return current;

        const next = new Set(current);
        if (isBusy) {
          next.add(connectorId);
        } else {
          next.delete(connectorId);
        }
        return next;
      });
    },
    [],
  );

  const closeSetupForm = useCallback(() => {
    setSelectedCatalog(null);
    clearPendingProviderIfNeeded();
    setError(null);
  }, [clearPendingProviderIfNeeded]);

  const openProviderSetup = useCallback(
    (item: McpConnectorCatalogItem) => {
      setSelectedCatalog(item);
      clearPendingProviderIfNeeded();
      setError(null);
    },
    [clearPendingProviderIfNeeded],
  );

  const beginOAuthFlow = useCallback(
    (providerId: McpProviderId | null, connectorId: string | null) => {
      // Reserve the flow before creation starts, including same-tick clicks.
      if (oauthAbortRef.current) {
        setError(
          "Finish or close the current authorization before starting another.",
        );
        return null;
      }
      const controller = new AbortController();
      oauthAbortRef.current = controller;
      setError(null);
      setOauthBusyProviderId(providerId);
      setOauthBusyId(connectorId);
      return controller;
    },
    [],
  );

  const finishOAuthFlow = useCallback((controller: AbortController) => {
    if (oauthAbortRef.current !== controller) return;
    oauthAbortRef.current = null;
    if (isMountedRef.current) {
      setOauthBusyId(null);
      setOauthBusyProviderId(null);
    }
  }, []);

  const authorizeConnector = useCallback(
    async (connectorId: string, controller: AbortController) => {
      if (controller.signal.aborted || !isMountedRef.current) return;
      setOauthBusyId(connectorId);
      const outcome = await authorizeConnectorInPopup(
        connectorId,
        controller.signal,
      );
      if (controller.signal.aborted || !isMountedRef.current) return;
      await refetchConnectors();
      if (controller.signal.aborted || !isMountedRef.current) return;
      if (outcome.ok) {
        dispatch(enableConnectorId(connectorId));
      } else if (outcome.error) {
        setError(outcome.error);
      }
    },
    [dispatch, refetchConnectors],
  );

  const handleOAuthConnect = useCallback(
    async (connectorId: string) => {
      const controller = beginOAuthFlow(null, connectorId);
      if (!controller) return;
      try {
        await authorizeConnector(connectorId, controller);
      } catch (err) {
        if (isMountedRef.current && !controller.signal.aborted) {
          setError(toErrorMessage(err, "OAuth authorization failed."));
        }
      } finally {
        finishOAuthFlow(controller);
      }
    },
    [authorizeConnector, beginOAuthFlow, finishOAuthFlow],
  );

  const handleCreateConnector = useCallback(
    async (submission: ConnectorSetupSubmission) => {
      setError(null);
      const isServerOAuthPreconfigured = preconfiguredOAuthProviders.has(
        submission.catalogItem.providerId,
      );
      const built = buildConnectorCreatePayload({
        ...submission,
        isServerOAuthPreconfigured,
      });
      if (!built.ok) {
        setError(built.error);
        return;
      }

      const isOAuth = built.payload.authMode === "oauth";
      const controller = isOAuth
        ? beginOAuthFlow(submission.catalogItem.providerId, null)
        : null;
      if (isOAuth && !controller) return;
      try {
        const created = await createMutation.mutateAsync(built.payload);
        if (!isMountedRef.current || controller?.signal.aborted) return;
        closeSetupForm();

        if (controller) {
          await authorizeConnector(created.id, controller);
        } else {
          dispatch(enableConnectorId(created.id));
        }
      } catch (err) {
        if (isMountedRef.current && !controller?.signal.aborted) {
          setError(toErrorMessage(err, "Failed to save MCP connector."));
        }
      } finally {
        if (controller) finishOAuthFlow(controller);
      }
    },
    [
      closeSetupForm,
      createMutation,
      dispatch,
      authorizeConnector,
      beginOAuthFlow,
      finishOAuthFlow,
      preconfiguredOAuthProviders,
    ],
  );

  const handleDirectOAuthConnect = useCallback(
    async (catalogItem: McpConnectorCatalogItem) => {
      const oauthPreset = catalogItem.presets.find(
        (preset) => preset.authMode === "oauth",
      );
      if (!oauthPreset) {
        setError(`${catalogItem.name} does not support OAuth authorization.`);
        return;
      }

      if (
        oauthPreset.requiresOAuthClientCredentials &&
        !preconfiguredOAuthProviders.has(catalogItem.providerId)
      ) {
        setError(
          `${catalogItem.name} OAuth requires server credentials to be configured first. Use "Via secret key" instead or set up ${catalogItem.name} OAuth env vars on the server.`,
        );
        return;
      }

      const controller = beginOAuthFlow(catalogItem.providerId, null);
      if (!controller) return;
      try {
        const existingPendingOAuth = connectors.find(
          (conn) =>
            conn.providerId === catalogItem.providerId &&
            conn.authMode === "oauth" &&
            conn.status !== "connected",
        );

        let targetId = existingPendingOAuth?.id ?? null;
        if (!targetId) {
          const built = buildConnectorCreatePayload({
            catalogItem,
            preset: oauthPreset,
            isServerOAuthPreconfigured: preconfiguredOAuthProviders.has(
              catalogItem.providerId,
            ),
            name: oauthPreset.label,
            url: oauthPreset.url ?? catalogItem.defaultUrl ?? "",
            command: oauthPreset.command ?? "",
            args: oauthPreset.args?.join(" ") ?? "",
            token: "",
            oauthClientId: "",
            oauthClientSecret: "",
            oauthScopes: oauthPreset.defaultOAuthScopes?.join(", ") ?? "",
            headers: "",
            env: {},
          });
          if (!built.ok) {
            setError(built.error);
            return;
          }

          const created = await createMutation.mutateAsync(built.payload);
          if (!isMountedRef.current || controller.signal.aborted) return;
          targetId = created.id;
        }

        await authorizeConnector(targetId, controller);
      } catch (err) {
        if (isMountedRef.current && !controller.signal.aborted) {
          setError(
            toErrorMessage(err, `Failed to start ${catalogItem.name} OAuth.`),
          );
        }
      } finally {
        finishOAuthFlow(controller);
      }
    },
    [
      connectors,
      createMutation,
      authorizeConnector,
      beginOAuthFlow,
      finishOAuthFlow,
      preconfiguredOAuthProviders,
    ],
  );

  const runConnectorAction = useCallback(
    async (
      connectorId: string,
      fallbackError: string,
      action: () => Promise<void>,
    ) => {
      setError(null);
      updateConnectorBusy(connectorId, true);
      try {
        await action();
      } catch (err) {
        if (isMountedRef.current) {
          setError(toErrorMessage(err, fallbackError));
        }
      } finally {
        if (isMountedRef.current) {
          updateConnectorBusy(connectorId, false);
        }
      }
    },
    [updateConnectorBusy],
  );

  const handleToggleEnabled = useCallback(
    async (connector: McpConnectionPublic) => {
      const nextEnabled = !connector.enabled;
      await runConnectorAction(
        connector.id,
        "Failed to update MCP connector.",
        async () => {
          await updateMutation.mutateAsync({
            id: connector.id,
            patch: { enabled: nextEnabled },
          });
          if (!isMountedRef.current) return;
          dispatch(
            nextEnabled
              ? enableConnectorId(connector.id)
              : disableConnectorId(connector.id),
          );
        },
      );
    },
    [dispatch, runConnectorAction, updateMutation],
  );

  const handleDelete = useCallback(
    async (connectorId: string) => {
      await runConnectorAction(
        connectorId,
        "Failed to remove MCP connector.",
        async () => {
          await deleteMutation.mutateAsync(connectorId);
          if (!isMountedRef.current) return;
          dispatch(disableConnectorId(connectorId));
        },
      );
    },
    [deleteMutation, dispatch, runConnectorAction],
  );

  const handleRefresh = useCallback(
    async (connectorId: string) => {
      setError(null);
      try {
        await refreshMutation.mutateAsync(connectorId);
      } catch (err) {
        if (isMountedRef.current) {
          setError(toErrorMessage(err, "Failed to refresh MCP connector."));
        }
      }
    },
    [refreshMutation],
  );

  const activeFocusedSectionId =
    focusedSectionId === "connected" && connectors.length === 0
      ? null
      : focusedSectionId;

  const isLoading = listLoading || catalogLoading;
  const loadError =
    (!catalogMeta ? catalogError : null) ??
    (!connectorsData ? connectorsError : null);
  const retryLoading = useCallback(() => {
    void refetchCatalog();
    void refetchConnectors();
  }, [refetchCatalog, refetchConnectors]);

  return {
    catalog,
    catalogCount: catalog.length,
    allConnectors: connectors,
    connectors: filteredConnectors,
    directorySections,
    activeSetupItem,
    oauthCallbackUrl,
    preconfiguredOAuthProviders,
    error,
    setError,
    isLoading,
    loadError,
    retryLoading,
    isSubmitting: createMutation.isPending,
    oauthBusyId,
    oauthBusyProviderId,
    busyConnectorIds,
    refreshingConnectorId: refreshMutation.isPending
      ? (refreshMutation.variables ?? null)
      : null,
    searchQuery,
    deferredQuery,
    setSearchQuery,
    focusedSectionId: activeFocusedSectionId,
    setFocusedSectionId,
    openProviderSetup,
    closeSetupForm,
    handleCreateConnector,
    handleDirectOAuthConnect,
    handleOAuthConnect,
    handleToggleEnabled,
    handleDelete,
    handleRefresh,
  };
}
