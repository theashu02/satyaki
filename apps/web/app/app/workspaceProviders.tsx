"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Provider as ReduxProvider } from "react-redux";
import { CompareStreamProvider } from "@/components/gemini/arena/compareStreamContext";
import { useWorkspacePersistence } from "@/hooks/useWorkspacePersistence";
import { useWorkspaceShortcuts } from "@/hooks/useWorkspaceShortcuts";
import { disposeStoreResources, makeStore, rootReducer } from "@/store";

function WorkspaceRuntimeBridge({ children }: { children: ReactNode }) {
  useWorkspacePersistence();
  useWorkspaceShortcuts();
  return <CompareStreamProvider>{children}</CompareStreamProvider>;
}

export function WorkspaceProviders({ children }: { children: ReactNode }) {
  const [store] = useState(makeStore);

  // Sync updated slice reducers into a Fast Refresh-retained store without crashing.
  useEffect(() => {
    store.replaceReducer(rootReducer);
  }, [store]);

  useEffect(() => () => disposeStoreResources(store), [store]);

  return (
    <ReduxProvider store={store}>
      <WorkspaceRuntimeBridge>{children}</WorkspaceRuntimeBridge>
    </ReduxProvider>
  );
}
