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
import type { ConnectorSetupSubmission } from "./connectorSetupForm";

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function useMcpConnectorsController() {
  const dispatch = useAppDispatch();
  const pendingProviderId = useAppSelector(
    (state) => state.workspaceUi.pendingConnectorProviderId,
  );

  const { data: catalogMeta, isLoading: catalogLoading } =
    useConnectorsCatalogMetaQuery();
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
  const [error, setError] = useState<string | null>(null);
  const [oauthBusyId, setOauthBusyId] = useState<string | null>(null);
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
    `${API_URL.replace(/\/$/, "")}/api/connectors/oauth/callback`;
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

  const handleOAuthConnect = useCallback(
    async (connectorId: string) => {
      oauthAbortRef.current?.abort();
      const controller = new AbortController();
      oauthAbortRef.current = controller;

      setError(null);
      setOauthBusyId(connectorId);
      try {
        const outcome = await authorizeConnectorInPopup(
          connectorId,
          controller.signal,
        );
        if (controller.signal.aborted || !isMountedRef.current) return;
        await refetchConnectors();
        if (!isMountedRef.current) return;
        if (outcome.ok) {
          dispatch(enableConnectorId(connectorId));
        } else if (outcome.error) {
          setError(outcome.error);
        }
      } catch (err) {
        if (isMountedRef.current && !controller.signal.aborted) {
          setError(toErrorMessage(err, "OAuth authorization failed."));
        }
      } finally {
        if (oauthAbortRef.current === controller) {
          oauthAbortRef.current = null;
          if (isMountedRef.current) {
            setOauthBusyId(null);
          }
        }
      }
    },
    [dispatch, refetchConnectors],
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

      try {
        const created = await createMutation.mutateAsync(built.payload);
        if (!isMountedRef.current) return;
        dispatch(enableConnectorId(created.id));
        closeSetupForm();

        if (created.authMode === "oauth") {
          await handleOAuthConnect(created.id);
        }
      } catch (err) {
        if (isMountedRef.current) {
          setError(toErrorMessage(err, "Failed to save MCP connector."));
        }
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

  const isLoading =
    (listLoading || catalogLoading) &&
    connectors.length === 0 &&
    catalog.length === 0;

  return {
    catalogCount: catalog.length,
    connectors: filteredConnectors,
    directorySections,
    activeSetupItem,
    oauthCallbackUrl,
    preconfiguredOAuthProviders,
    error,
    setError,
    isLoading,
    isSubmitting: createMutation.isPending,
    oauthBusyId,
    busyConnectorIds,
    refreshingConnectorId: refreshMutation.isPending
      ? (refreshMutation.variables ?? null)
      : null,
    searchQuery,
    setSearchQuery,
    focusedSectionId: activeFocusedSectionId,
    setFocusedSectionId,
    openProviderSetup,
    closeSetupForm,
    handleCreateConnector,
    handleOAuthConnect,
    handleToggleEnabled,
    handleDelete,
    handleRefresh,
  };
}
