"use client";

import { queryOptions, useQuery } from "@tanstack/react-query";
import { getApiHealth } from "@/lib/api";
import { queryKeys } from "./keys";

export const healthQueryOptions = () =>
  queryOptions({
    queryKey: queryKeys.health,
    queryFn: ({ signal }) => getApiHealth(signal),
  });

export function useApiHealthQuery(enabled = true) {
  return useQuery({
    ...healthQueryOptions(),
    enabled,
  });
}
