"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@repo/ui/button";
import { Loader } from "@repo/ui/loader";
import { healthQueryOptions } from "@/hooks/queries/health";

export default function Home() {
  const healthQuery = useQuery({
    ...healthQueryOptions(),
    enabled: false,
  });

  const checkHealth = () => {
    void healthQuery.refetch();
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-16 text-foreground">
      {/* <section className="w-full max-w-lg space-y-8 rounded-2xl border bg-card p-8 shadow-sm sm:p-10">
        <div className="space-y-3">
          <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
            Satyaki API
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Check the connection
          </h1>
          <p className="text-muted-foreground">
            Use the button to call the API health endpoint through Eden and
            TanStack Query.
          </p>
        </div>

        <Button
          className="w-full sm:w-auto"
          disabled={healthQuery.isFetching}
          onClick={checkHealth}
        >
          {healthQuery.isFetching ? (
            <Loader className="text-primary-foreground" label="Checking..." />
          ) : (
            "Hello shadcn"
          )}
        </Button>

        {healthQuery.isSuccess && (
          <p
            aria-live="polite"
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300"
            role="status"
          >
            API status: <strong>{healthQuery.data.status}</strong>
          </p>
        )}

        {healthQuery.isError && (
          <p
            aria-live="assertive"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            role="alert"
          >
            Health check failed: {healthQuery.error.message}
          </p>
        )}
      </section> */}
      <Loader size="lg" color="muted" label="Evaluating responses..." />
    </main>
  );
}
