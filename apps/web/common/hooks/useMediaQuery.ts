"use client";

import { useCallback, useSyncExternalStore } from "react";

export function useMediaQuery(query: string, serverSnapshot = false): boolean {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (typeof window === "undefined" || !window.matchMedia) {
        return () => {};
      }
      const mediaQuery = window.matchMedia(query);
      mediaQuery.addEventListener("change", onStoreChange);
      return () => mediaQuery.removeEventListener("change", onStoreChange);
    },
    [query],
  );

  const getSnapshot = useCallback(() => {
    if (typeof window === "undefined" || !window.matchMedia) {
      return serverSnapshot;
    }
    return window.matchMedia(query).matches;
  }, [query, serverSnapshot]);

  return useSyncExternalStore(subscribe, getSnapshot, () => serverSnapshot);
}
