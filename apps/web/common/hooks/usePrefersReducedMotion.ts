"use client";

import { useMediaQuery } from "./useMediaQuery";

export function usePrefersReducedMotion(override?: boolean): boolean {
  const systemReduced = useMediaQuery(
    "(prefers-reduced-motion: reduce)",
    false,
  );
  return Boolean(override || systemReduced);
}
