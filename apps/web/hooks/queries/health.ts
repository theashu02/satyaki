import { queryOptions } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryKeys } from "./keys";

export const healthQueryOptions = () =>
  queryOptions({
    queryKey: queryKeys.health,
    queryFn: async () => {
      const response = await api.api.health.get();

      if (response.error) {
        throw new Error(`API health request failed (${response.status})`);
      }

      return response.data;
    },
  });
