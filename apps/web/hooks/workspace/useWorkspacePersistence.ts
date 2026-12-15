"use client";

import { useEffect } from "react";
import { loadPersistedWorkspace, scheduleIdleTask } from "@/common";
import { hydrateWorkspaceData } from "@/store";
import { useAppDispatch, useAppStore } from "@/store/hooks";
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
