"use client";

import { useMediaQuery } from "@/common/hooks/useMediaQuery";

export function useIsDesktopViewport(): boolean {
  return useMediaQuery("(min-width: 1024px)", true);
}
