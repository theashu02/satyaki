"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AlertCircle, Plug, X } from "lucide-react";
import { Alert, AlertDescription } from "@repo/ui/alert";
import { Button, buttonVariants } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES } from "@/common";
import { enableConnectorId, setDraft, startNewChatThunk } from "@/store";
import { useAppDispatch } from "@/store/hooks";
import { PluginDetailSkeleton, PluginSetupSkeleton } from "../views/plugins/pluginsLoading";
import { PluginsLoadError } from "../views/plugins/pluginsLoadError";
import { useMcpConnectorsController } from "../modals/connectors/useMcpConnectorsController";
import { PluginDetailView } from "../views/plugins/pluginDetailView";
import { PluginsBreadcrumb, type BreadcrumbItem } from "../views/plugins/pluginsToolbar";

const ConnectorSetupForm = dynamic(
  () => import("../modals/connectors/connectorSetupForm").then((mod) => mod.ConnectorSetupForm),
  { loading: PluginSetupSkeleton },
);

export function PluginDetailRoute({ pluginId }: { pluginId: string }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const {
    catalog,
    allConnectors,
    activeSetupItem,
    oauthCallbackUrl,
    preconfiguredOAuthProviders,
    error,
    setError,
    isLoading,
    loadError,
    retryLoading,
    isSubmitting,
    oauthBusyId,
    oauthBusyProviderId,
    busyConnectorIds,
    refreshingConnectorId,
    openProviderSetup,
    closeSetupForm,
    handleCreateConnector,
    handleDirectOAuthConnect,
    handleToggleEnabled,
    handleDelete,
    handleRefresh,
  } = useMcpConnectorsController();

  const normalizedId = pluginId.trim().toLowerCase();
  const catalogItem = useMemo(
    () => catalog.find((item) => item.providerId.toLowerCase() === normalizedId) ?? null,
    [catalog, normalizedId],
  );

  const connectedInstances = useMemo(
    () =>
      catalogItem ? allConnectors.filter((conn) => conn.providerId === catalogItem.providerId) : [],
    [allConnectors, catalogItem],
  );

  const isSetupOpen =
    Boolean(catalogItem) && activeSetupItem?.providerId === catalogItem?.providerId;

  const breadcrumbs = useMemo<BreadcrumbItem[]>(() => {
    const items: BreadcrumbItem[] = [{ label: "Plugins", href: APP_ROUTES.plugins }];
    if (!catalogItem) {
      items.push({ label: pluginId });
      return items;
    }
    if (isSetupOpen) {
      items.push({ label: catalogItem.name, onClick: closeSetupForm });
      items.push({ label: "Secret key setup" });
      return items;
    }
    items.push({ label: catalogItem.name });
    return items;
  }, [catalogItem, closeSetupForm, isSetupOpen, pluginId]);

  const handleTryPrompt = useCallback(
    (prompt: string, connectorId?: string) => {
      dispatch(startNewChatThunk());
      if (connectorId) {
        dispatch(enableConnectorId(connectorId));
      }
      dispatch(setDraft(prompt));
      router.push(APP_ROUTES.chat);
    },
    [dispatch, router],
  );

  let isOAuthBusy =
    Boolean(catalogItem) && oauthBusyProviderId === catalogItem?.providerId;
  let isBusy = false;
  let isRefreshing = false;
  for (const conn of connectedInstances) {
    if (oauthBusyId === conn.id) isOAuthBusy = true;
    if (busyConnectorIds.has(conn.id)) isBusy = true;
    if (refreshingConnectorId === conn.id) isRefreshing = true;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 px-4 pt-2 sm:px-5 sm:pt-3">
        <PluginsBreadcrumb items={breadcrumbs} />
      </div>
      <div className="gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-16 sm:px-5">
        <div className="mx-auto w-full max-w-4xl">

        {error ? (
          <Alert variant="destructive" className="mb-4 pr-9">
            <AlertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="text-destructive hover:bg-destructive/15 hover:text-destructive absolute top-2 right-2 rounded-full"
            >
              <X className="size-3.5" />
            </Button>
          </Alert>
        ) : null}

        {loadError ? (
          <PluginsLoadError onRetry={retryLoading} />
        ) : isLoading ? (
          <PluginDetailSkeleton />
        ) : !catalogItem ? (
          <div className="border-gemini-border flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-16 text-center">
            <Plug className="text-gemini-text-subtle mb-2 size-5" />
            <h1 className="text-gemini-text text-base font-medium">Plugin not found</h1>
            <p className="text-gemini-text-subtle mt-1 text-sm">
              We couldn&apos;t find a connector matching &ldquo;{pluginId}&rdquo;.
            </p>
            <Link
              href={APP_ROUTES.plugins}
              className={cn(
                buttonVariants({ variant: "default" }),
                "bg-button-primary text-button-primary-foreground hover:bg-button-primary/90 mt-5 h-9 rounded-full px-4 text-sm font-normal",
              )}
            >
              Back to Plugins
            </Link>
          </div>
        ) : isSetupOpen ? (
          <div className="pt-2">
            <ConnectorSetupForm
              key={catalogItem.providerId}
              catalogItem={catalogItem}
              oauthCallbackUrl={oauthCallbackUrl}
              isServerOAuthPreconfigured={preconfiguredOAuthProviders.has(catalogItem.providerId)}
              isSubmitting={isSubmitting}
              excludeOAuthPresets
              onCancel={closeSetupForm}
              onError={setError}
              onSubmit={handleCreateConnector}
            />
          </div>
        ) : (
          <PluginDetailView
            item={catalogItem}
            connectedInstances={connectedInstances}
            onConnectOAuth={() => void handleDirectOAuthConnect(catalogItem)}
            onConnectSecretKey={() => openProviderSetup(catalogItem)}
            onTryPrompt={handleTryPrompt}
            onToggleEnabled={handleToggleEnabled}
            onRefresh={handleRefresh}
            onDelete={handleDelete}
            isOAuthBusy={isOAuthBusy}
            isBusy={isBusy}
            isRefreshing={isRefreshing}
          />
        )}
        </div>
      </div>
    </div>
  );
}
