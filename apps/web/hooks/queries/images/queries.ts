"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ImageListResponse,
  ImageTemplateCategory,
  ImageTemplatesResponse,
} from "@satyaki/types";
import {
  deleteGeneratedImage,
  getImagesList,
  getImageTemplates,
} from "@/lib/api";
import { queryKeys } from "../keys";

export function useImageTemplatesQuery(options?: {
  category?: ImageTemplateCategory | null;
  initialData?: ImageTemplatesResponse;
  enabled?: boolean;
}) {
  const category = options?.category ?? null;

  return useQuery<ImageTemplatesResponse, Error>({
    queryKey: queryKeys.images.templates(category),
    queryFn: ({ signal }) => getImageTemplates({ category, signal }),
    initialData: options?.initialData?.items.length
      ? options.initialData
      : undefined,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    enabled: options?.enabled ?? true,
  });
}

export function useImageHistoryQuery(options?: {
  limit?: number;
  offset?: number;
  enabled?: boolean;
}) {
  const limit = options?.limit ?? 40;
  const offset = options?.offset ?? 0;

  return useQuery<ImageListResponse, Error>({
    queryKey: queryKeys.images.list(limit, offset),
    queryFn: ({ signal }) => getImagesList({ limit, offset, signal }),
    staleTime: 30_000,
    enabled: options?.enabled ?? true,
  });
}

export function useDeleteImageMutation() {
  const queryClient = useQueryClient();

  return useMutation<{ deleted: boolean; id: string }, Error, string>({
    mutationKey: [...queryKeys.images.all, "delete"],
    mutationFn: (id) => deleteGeneratedImage(id),
    onSuccess: (_data, id) => {
      queryClient.setQueriesData<ImageListResponse>(
        { queryKey: [...queryKeys.images.all, "list"] },
        (prev) => {
          if (!prev) return prev;
          const nextItems = prev.items.filter((item) => item.id !== id);
          if (nextItems.length === prev.items.length) return prev;
          return {
            ...prev,
            items: nextItems,
            total: Math.max(0, prev.total - 1),
          };
        },
      );
      void queryClient.invalidateQueries({
        queryKey: [...queryKeys.images.all, "list"],
      });
    },
  });
}
