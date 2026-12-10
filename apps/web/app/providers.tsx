"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Provider as ReduxProvider } from "react-redux";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@repo/ui/tooltip";
import { CompareStreamProvider } from "../components/gemini/arena/compareStreamContext";
import { useWorkspacePersistence } from "../hooks/useWorkspacePersistence";
import { useWorkspaceShortcuts } from "../hooks/useWorkspaceShortcuts";
import { getQueryClient } from "../lib/query-client";
import { disposeStoreResources, makeStore } from "../store";

const ReactQueryDevtools =
  process.env.NODE_ENV === "development"
    ? dynamic(
        () =>
          import("@tanstack/react-query-devtools").then(
            (mod) => mod.ReactQueryDevtools,
          ),
        { ssr: false },
      )
    : null;

function WorkspaceRuntimeBridge({ children }: { children: ReactNode }) {
  useWorkspacePersistence();
  useWorkspaceShortcuts();
  return <CompareStreamProvider>{children}</CompareStreamProvider>;
}

export function Providers({ children }: { children: ReactNode }) {
  const [store] = useState(makeStore);
  const [queryClient] = useState(getQueryClient);

  useEffect(() => () => disposeStoreResources(store), [store]);

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
      <ReduxProvider store={store}>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider delay={250}>
            <WorkspaceRuntimeBridge>{children}</WorkspaceRuntimeBridge>
          </TooltipProvider>
          {ReactQueryDevtools ? (
            <ReactQueryDevtools initialIsOpen={false} />
          ) : null}
        </QueryClientProvider>
      </ReduxProvider>
    </ThemeProvider>
  );
}
