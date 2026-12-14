"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { APP_ROUTES } from "@/common/config/routes";
import { cycleSelectedModel } from "@/store/slices/composerSlice";
import { useAppStore } from "@/store/hooks";
import { startNewChatThunk } from "@/store/thunks";
import { setSearchOpen } from "@/store/slices/workspaceUiSlice";

export function useWorkspaceShortcuts(): void {
  const store = useAppStore();
  const router = useRouter();
  const segment = useSelectedLayoutSegment();
  const routerRef = useRef(router);
  const segmentRef = useRef(segment);

  useEffect(() => {
    routerRef.current = router;
    segmentRef.current = segment;
  }, [router, segment]);

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      const isModifier = event.metaKey || event.ctrlKey;
      if (!isModifier) return;

      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        store.dispatch(setSearchOpen(true));
      } else if (event.shiftKey && key === "o") {
        event.preventDefault();
        store.dispatch(startNewChatThunk());
        if (segmentRef.current !== null) {
          routerRef.current.push(APP_ROUTES.chat);
        }
      } else if (event.shiftKey && key === "m") {
        event.preventDefault();
        store.dispatch(cycleSelectedModel());
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [store]);
}
