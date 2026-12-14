"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { McpConnectionPublic } from "@satyaki/types";
import {
  createMcpConnector,
  deleteMcpConnector,
  refreshMcpConnector,
  updateMcpConnector,
  type CreateConnectorPayload,
  type UpdateConnectorPayload,
} from "@/lib/api";
import { queryKeys } from "../keys";

export function useCreateConnectorMutation() {
  const queryClient = useQueryClient();

  return useMutation<McpConnectionPublic, Error, CreateConnectorPayload>({
    mutationFn: (payload) => createMcpConnector(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.connectors.list(),
      });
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
      void queryClient.invalidateQueries({
        queryKey: queryKeys.connectors.list(),
      });
    },
  });
}

export function useRefreshConnectorMutation() {
  const queryClient = useQueryClient();

  return useMutation<McpConnectionPublic, Error, string>({
    mutationFn: (id) => refreshMcpConnector(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.connectors.list(),
      });
    },
  });
}

export function useDeleteConnectorMutation() {
  const queryClient = useQueryClient();

  return useMutation<boolean, Error, string>({
    mutationFn: (id) => deleteMcpConnector(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.connectors.list(),
      });
    },
  });
}
