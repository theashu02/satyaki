"use client";

import { useQuery } from "@tanstack/react-query";
import { getCurrentUserAction } from "@/app/auth/actions";
import { userKeys } from "./keys";

export function useCurrentUserQuery() {
  return useQuery({
    queryKey: userKeys.me,
    queryFn: () => getCurrentUserAction(),
    staleTime: 5 * 60 * 1000,
  });
}
