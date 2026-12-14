"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Provider as ReduxProvider } from "react-redux";
import { ChatStreamProvider } from "@/components/gemini/chat/chatStreamContext";
import { useWorkspacePersistence } from "@/hooks/workspace/useWorkspacePersistence";
import { useWorkspaceShortcuts } from "@/hooks/workspace/useWorkspaceShortcuts";
import { disposeStoreResources, makeStore, rootReducer } from "@/store";

function WorkspaceRuntimeBridge({ children }: { children: ReactNode }) {
  useWorkspacePersistence();
  useWorkspaceShortcuts();
  return <ChatStreamProvider>{children}</ChatStreamProvider>;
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
