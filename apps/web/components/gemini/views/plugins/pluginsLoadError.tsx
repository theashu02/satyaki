"use client";

import { Alert, AlertDescription } from "@repo/ui/alert";
import { Button } from "@repo/ui/button";

export function PluginsLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>
        <p>Unable to load plugins. Please try again.</p>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </AlertDescription>
    </Alert>
  );
}
