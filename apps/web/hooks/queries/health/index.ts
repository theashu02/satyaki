"use client";

import { useQuery } from "@tanstack/react-query";
import { getApiHealth } from "@/lib/api";
import { queryKeys } from "../keys";

export function useApiHealthQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: ({ signal }) => getApiHealth(signal),
    enabled,
  });
}
