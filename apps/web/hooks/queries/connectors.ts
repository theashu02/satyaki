"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  McpConnectionPublic,
  McpConnectorCatalogItem,
} from "@satyaki/types";
import {
  API_URL,
  createMcpConnector,
  deleteMcpConnector,
  getConnectorsCatalogResponse,
  getConnectorsList,
  refreshMcpConnector,
  startMcpConnectorOAuth,
  updateMcpConnector,
  type ConnectorsCatalogResponse,
  type CreateConnectorPayload,
  type UpdateConnectorPayload,
} from "@/lib/api";
import { queryKeys } from "./keys";

export function useConnectorsCatalogMetaQuery() {
  return useQuery<ConnectorsCatalogResponse, Error>({
    queryKey: queryKeys.connectors.catalog(),
    queryFn: ({ signal }) => getConnectorsCatalogResponse(signal),
    staleTime: 5 * 60 * 1000,
  });
}

export function useConnectorsCatalogQuery() {
  return useQuery<ConnectorsCatalogResponse, Error, McpConnectorCatalogItem[]>({
    queryKey: queryKeys.connectors.catalog(),
    queryFn: ({ signal }) => getConnectorsCatalogResponse(signal),
    select: (data) => data.catalog,
    staleTime: 5 * 60 * 1000,
  });
}

export function useConnectorsListQuery(options?: { enabled?: boolean }) {
  return useQuery<McpConnectionPublic[], Error>({
    queryKey: queryKeys.connectors.list(),
    queryFn: ({ signal }) => getConnectorsList(signal),
    enabled: options?.enabled ?? true,
    staleTime: 15 * 1000,
  });
}

export function useCreateConnectorMutation() {
  const queryClient = useQueryClient();

  return useMutation<McpConnectionPublic, Error, CreateConnectorPayload>({
    mutationFn: (payload) => createMcpConnector(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.connectors.list() });
    },
  });
}

export function useUpdateConnectorMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    McpConnectionPublic,
    Error,
    { id: string; patch: UpdateConnectorPayload }
  >({
    mutationFn: ({ id, patch }) => updateMcpConnector(id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.connectors.list() });
    },
  });
}

export function useRefreshConnectorMutation() {
  const queryClient = useQueryClient();

  return useMutation<McpConnectionPublic, Error, string>({
    mutationFn: (id) => refreshMcpConnector(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.connectors.list() });
    },
  });
}

export function useDeleteConnectorMutation() {
  const queryClient = useQueryClient();

  return useMutation<boolean, Error, string>({
    mutationFn: (id) => deleteMcpConnector(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.connectors.list() });
    },
  });
}

export interface OAuthPopupResult {
  ok: boolean;
  connectorId?: string;
  error?: string;
}

/**
 * Initiates MCP OAuth 2.1 + PKCE in a popup window, cleaning up message and
 * close-watcher timers deterministically on completion, cancel, or timeout.
 */
export async function authorizeConnectorInPopup(
  connectorId: string,
): Promise<OAuthPopupResult> {
  const started = await startMcpConnectorOAuth(connectorId, API_URL);
  if (started.status === "authorized") {
    return { ok: true, connectorId: started.connector.id };
  }

  if (typeof window === "undefined") {
    throw new Error("OAuth authorization popup requires a browser window.");
  }

  const width = 520;
  const height = 660;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  const popup = window.open(
    started.authorizationUrl,
    `satyaki_mcp_oauth_${connectorId}`,
    `popup=yes,width=${width},height=${height},left=${left},top=${top}`,
  );

  if (!popup) {
    throw new Error(
      "Popup was blocked by the browser. Please allow popups for this site and try again.",
    );
  }

  const expectedApiOrigin = new URL(API_URL).origin;
  const expectedCallbackOrigin = started.callbackOrigin
    ? (() => {
        try {
          return new URL(started.callbackOrigin).origin;
        } catch {
          return null;
        }
      })()
    : null;

  return new Promise<OAuthPopupResult>((resolve) => {
    let settled = false;
    let pollId: number | null = null;
    let timeoutId: number | null = null;

    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      if (pollId !== null) {
        window.clearInterval(pollId);
        pollId = null;
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const finish = (result: OAuthPopupResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== expectedApiOrigin &&
        event.origin !== expectedCallbackOrigin
      ) {
        return;
      }
      const data = event.data as
        | { type?: unknown; ok?: unknown; connectorId?: unknown; error?: unknown }
        | undefined;
      if (!data || data.type !== "satyaki-mcp-oauth") return;
      finish({
        ok: Boolean(data.ok),
        connectorId:
          typeof data.connectorId === "string" ? data.connectorId : connectorId,
        error: typeof data.error === "string" ? data.error : undefined,
      });
    };

    window.addEventListener("message", onMessage);

    pollId = window.setInterval(() => {
      if (popup.closed) {
        finish({
          ok: false,
          connectorId,
          error: "Authorization window was closed before completing.",
        });
      }
    }, 350);

    timeoutId = window.setTimeout(() => {
      try {
        popup.close();
      } catch {
        // Ignore cross-origin close restrictions
      }
      finish({
        ok: false,
        connectorId,
        error: "OAuth authorization timed out.",
      });
    }, 5 * 60 * 1000);
  });
}
