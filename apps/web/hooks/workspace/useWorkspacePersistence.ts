"use client";

import { useEffect } from "react";
import { scheduleIdleTask } from "@/common/utils/async";
import { loadPersistedWorkspace } from "@/common/utils/storage";
import { useAppDispatch, useAppStore } from "@/store/hooks";
import { hydrateWorkspaceData } from "@/store/slices/conversations";
import { subscribeWorkspacePersistence } from "./workspacePersistence";

export function useWorkspacePersistence(): void {
  const dispatch = useAppDispatch();
  const store = useAppStore();

  useEffect(() => {
    return scheduleIdleTask(() => {
      dispatch(hydrateWorkspaceData(loadPersistedWorkspace()));
    }, 0);
  }, [dispatch]);

  useEffect(() => subscribeWorkspacePersistence(store), [store]);
}
