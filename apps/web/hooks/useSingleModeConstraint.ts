"use client";

import { useMemo } from "react";
import type { McpConnectionPublic } from "@satyaki/types";
import { useConnectorsListQuery } from "@/hooks/queries/connectors";
import { useAppSelector } from "@/store/hooks";
import { selectIsImageMode } from "@/store/selectors";
import {
  isPdfAttachment,
  resolveActiveConnectorIds,
  resolveSingleModeLock,
} from "./compareStreamHelpers";

const EMPTY_CONNECTORS: McpConnectionPublic[] = [];

export function useSingleModeConstraint(overrides?: {
  imageMode?: boolean;
  webSearchMode?: boolean;
  connectorsActive?: boolean;
}) {
  const activeTool = useAppSelector((state) => state.composer.activeTool);
  const attachments = useAppSelector((state) => state.composer.attachments);
  const enabledConnectorIds = useAppSelector(
    (state) => state.composer.enabledConnectorIds,
  );
  const excludedConnectorIds = useAppSelector(
    (state) => state.composer.excludedConnectorIds,
  );
  const storeIsImageMode = useAppSelector(selectIsImageMode);
  const isImageMode = overrides?.imageMode ?? storeIsImageMode;

  const { data: configuredConnectors = EMPTY_CONNECTORS } =
    useConnectorsListQuery({ enabled: !isImageMode });

  const activeConnectors = useMemo(() => {
    if (isImageMode || configuredConnectors.length === 0) {
      return EMPTY_CONNECTORS;
    }
    const activeSet = new Set(
      resolveActiveConnectorIds(
        configuredConnectors,
        excludedConnectorIds,
        enabledConnectorIds,
      ),
    );
    const matched = configuredConnectors.filter(
      (conn) =>
        conn.enabled &&
        conn.status !== "disconnected" &&
        activeSet.has(conn.id),
    );
    return matched.length > 0 ? matched : EMPTY_CONNECTORS;
  }, [
    configuredConnectors,
    enabledConnectorIds,
    excludedConnectorIds,
    isImageMode,
  ]);

  const hasActiveConnectors =
    !isImageMode &&
    (overrides?.connectorsActive ?? activeConnectors.length > 0);
  const isWebSearchMode =
    !isImageMode &&
    !hasActiveConnectors &&
    (overrides?.webSearchMode ?? activeTool === "web-search");
  const hasPdfAttachment = useMemo(
    () => attachments.some(isPdfAttachment),
    [attachments],
  );

  const lockState = useMemo(
    () =>
      resolveSingleModeLock({
        isImageMode,
        isWebSearchMode,
        activeTool,
        hasActiveConnectors,
        hasPdfAttachment,
      }),
    [
      activeTool,
      hasActiveConnectors,
      hasPdfAttachment,
      isImageMode,
      isWebSearchMode,
    ],
  );

  return {
    activeTool,
    configuredConnectors,
    activeConnectors,
    hasActiveConnectors,
    hasPdfAttachment,
    isImageMode,
    isWebSearchMode,
    ...lockState,
  };
}
