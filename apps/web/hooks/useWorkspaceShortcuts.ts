"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { cycleSelectedModel } from "@/store/composerSlice";
import { useAppStore } from "@/store/hooks";
import { startNewChatThunk } from "@/store/workspaceThunks";
import { setSearchOpen } from "@/store/workspaceUiSlice";

export function useWorkspaceShortcuts(): void {
  const store = useAppStore();
  const pathname = usePathname();
  const router = useRouter();
  const pathnameRef = useRef(pathname);
  const routerRef = useRef(router);

  useEffect(() => {
    pathnameRef.current = pathname;
    routerRef.current = router;
  }, [pathname, router]);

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
        if (pathnameRef.current !== "/") {
          routerRef.current.push("/");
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
