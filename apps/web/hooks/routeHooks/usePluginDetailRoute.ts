"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { APP_ROUTES } from "@/common";
import { useMcpConnectorsController } from "@/hooks/modalHooks/useMcpConnectorsController";
import { enableConnectorId, setDraft, startNewChatThunk } from "@/store";
import { useAppDispatch } from "@/store/hooks";
import type { BreadcrumbItem } from "@/components/gemini/views/plugins/pluginsToolbar";

export function usePluginDetailRoute(pluginId: string) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const controller = useMcpConnectorsController();
  const {
    catalog,
    allConnectors,
    activeSetupItem,
    oauthBusyId,
    oauthBusyProviderId,
    busyConnectorIds,
    refreshingConnectorId,
    closeSetupForm,
  } = controller;

  const normalizedId = pluginId.trim().toLowerCase();
  const catalogItem = useMemo(
    () => catalog.find((item) => item.providerId.toLowerCase() === normalizedId) ?? null,
    [catalog, normalizedId],
  );

  const connectedInstances = useMemo(
    () =>
      catalogItem ? allConnectors.filter((conn) => conn.providerId === catalogItem.providerId) : [],
    [allConnectors, catalogItem],
  );

  const isSetupOpen =
    Boolean(catalogItem) && activeSetupItem?.providerId === catalogItem?.providerId;

  const breadcrumbs = useMemo<BreadcrumbItem[]>(() => {
    const root: BreadcrumbItem = { label: "Plugins", href: APP_ROUTES.plugins };
    if (!catalogItem) return [root, { label: pluginId }];
    if (isSetupOpen) {
      return [
        root,
        { label: catalogItem.name, onClick: closeSetupForm },
        { label: "Secret key setup" },
      ];
    }
    return [root, { label: catalogItem.name }];
  }, [catalogItem, closeSetupForm, isSetupOpen, pluginId]);

  const handleTryPrompt = useCallback(
    (prompt: string, connectorId?: string) => {
      dispatch(startNewChatThunk());
      if (connectorId) dispatch(enableConnectorId(connectorId));
      dispatch(setDraft(prompt));
      router.push(APP_ROUTES.chat);
    },
    [dispatch, router],
  );

  const isOAuthBusy =
    (catalogItem !== null && oauthBusyProviderId === catalogItem.providerId) ||
    connectedInstances.some((conn) => oauthBusyId === conn.id);
  const isBusy = connectedInstances.some((conn) => busyConnectorIds.has(conn.id));
  const isRefreshing = connectedInstances.some((conn) => refreshingConnectorId === conn.id);

  return {
    ...controller,
    catalogItem,
    connectedInstances,
    isSetupOpen,
    breadcrumbs,
    handleTryPrompt,
    isOAuthBusy,
    isBusy,
    isRefreshing,
  };
}
