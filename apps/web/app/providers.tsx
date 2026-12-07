"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { QueryClientProvider } from "@tanstack/react-query";
import { Provider as ReduxProvider } from "react-redux";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@repo/ui/tooltip";
import { getQueryClient } from "../lib/query-client";
import { disposeStoreResources, makeStore } from "../store";

export function Providers({ children }: { children: ReactNode }) {
  const [store] = useState(makeStore);
  const [queryClient] = useState(getQueryClient);

  useEffect(() => () => disposeStoreResources(store), [store]);

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
      <ReduxProvider store={store}>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider delay={250}>
            {children}
          </TooltipProvider>
          <ReactQueryDevtools initialIsOpen={false} />
        </QueryClientProvider>
      </ReduxProvider>
    </ThemeProvider>
  );
}
