"use client";

import { useQuery } from "@tanstack/react-query";
import type {
  McpConnectionPublic,
  McpConnectorCatalogItem,
} from "@satyaki/types";
import {
  getConnectorsCatalogResponse,
  getConnectorsList,
  type ConnectorsCatalogResponse,
} from "@/lib/api";
import { queryKeys } from "../keys";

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
