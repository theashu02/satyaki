"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { AlertCircle, Plug, X } from "lucide-react";
import { Alert, AlertDescription } from "@repo/ui/alert";
import { Button, buttonVariants } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES } from "@/common";
import { PLUGIN_DETAIL_ROUTE_STYLES } from "@/css/routes.styles";
import { usePluginDetailRoute } from "@/hooks/routeHooks/usePluginDetailRoute";
import { PluginDetailSkeleton, PluginSetupSkeleton } from "../views/plugins/pluginsLoading";
import { PluginsLoadError } from "../views/plugins/pluginsLoadError";
import { PluginDetailView } from "../views/plugins/pluginDetailView";
import { PluginsBreadcrumb } from "../views/plugins/pluginsToolbar";

const ConnectorSetupForm = dynamic(
  () => import("../modals/connectors/connectorSetupForm").then((mod) => mod.ConnectorSetupForm),
  { loading: PluginSetupSkeleton },
);

export function PluginDetailRoute({ pluginId }: { pluginId: string }) {
  const {
    catalogItem,
    connectedInstances,
    isSetupOpen,
    breadcrumbs,
    oauthCallbackUrl,
    preconfiguredOAuthProviders,
    error,
    setError,
    isLoading,
    loadError,
    retryLoading,
    isSubmitting,
    isOAuthBusy,
    isBusy,
    isRefreshing,
    openProviderSetup,
    closeSetupForm,
    handleCreateConnector,
    handleDirectOAuthConnect,
    handleTryPrompt,
    handleToggleEnabled,
    handleRefresh,
    handleDelete,
  } = usePluginDetailRoute(pluginId);

  return (
    <div className={PLUGIN_DETAIL_ROUTE_STYLES.root}>
      <div className={PLUGIN_DETAIL_ROUTE_STYLES.breadcrumbWrap}>
        <PluginsBreadcrumb items={breadcrumbs} />
      </div>
      <div className={PLUGIN_DETAIL_ROUTE_STYLES.scrollBody}>
        <div className={PLUGIN_DETAIL_ROUTE_STYLES.inner}>
          {error ? (
            <Alert variant="destructive" className={PLUGIN_DETAIL_ROUTE_STYLES.errorAlert}>
              <AlertCircle className={PLUGIN_DETAIL_ROUTE_STYLES.alertIcon} />
              <AlertDescription>{error}</AlertDescription>
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className={PLUGIN_DETAIL_ROUTE_STYLES.dismissBtn}
              >
                <X className={PLUGIN_DETAIL_ROUTE_STYLES.dismissIcon} />
              </Button>
            </Alert>
          ) : null}

          {loadError ? (
            <PluginsLoadError onRetry={retryLoading} />
          ) : isLoading ? (
            <PluginDetailSkeleton />
          ) : !catalogItem ? (
            <div className={PLUGIN_DETAIL_ROUTE_STYLES.notFoundCard}>
              <Plug className={PLUGIN_DETAIL_ROUTE_STYLES.notFoundIcon} />
              <h1 className={PLUGIN_DETAIL_ROUTE_STYLES.notFoundTitle}>Plugin not found</h1>
              <p className={PLUGIN_DETAIL_ROUTE_STYLES.notFoundDesc}>
                We couldn&apos;t find a connector matching &ldquo;{pluginId}&rdquo;.
              </p>
              <Link
                href={APP_ROUTES.plugins}
                className={cn(
                  buttonVariants({ variant: "default" }),
                  PLUGIN_DETAIL_ROUTE_STYLES.backLink,
                )}
              >
                Back to Plugins
              </Link>
            </div>
          ) : isSetupOpen ? (
            <div className={PLUGIN_DETAIL_ROUTE_STYLES.setupWrap}>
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
