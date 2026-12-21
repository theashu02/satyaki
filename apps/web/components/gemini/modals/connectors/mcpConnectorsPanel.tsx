"use client";

import { AlertCircle, Search, X } from "lucide-react";
import { Alert, AlertDescription } from "@repo/ui/alert";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { ConnectedMcpRow, UnconnectedMcpRow } from "./connectorListRow";
import {
  ConnectorDirectorySkeleton,
  ConnectorSection,
} from "./connectorSection";
import { ConnectorSetupForm } from "./connectorSetupForm";
import { useMcpConnectorsController } from "./useMcpConnectorsController";

const SECTION_OVERVIEW_LIMIT = 6;
const SEARCH_THRESHOLD = 8;

export function McpConnectorsPanel({
  showAllItems = false,
}: {
  showAllItems?: boolean;
}) {
  const {
    catalogCount,
    connectors,
    directorySections,
    activeSetupItem,
    oauthCallbackUrl,
    preconfiguredOAuthProviders,
    error,
    setError,
    isLoading,
    isSubmitting,
    oauthBusyId,
    busyConnectorIds,
    refreshingConnectorId,
    searchQuery,
    setSearchQuery,
    focusedSectionId,
    setFocusedSectionId,
    openProviderSetup,
    closeSetupForm,
    handleCreateConnector,
    handleOAuthConnect,
    handleToggleEnabled,
    handleDelete,
    handleRefresh,
  } = useMcpConnectorsController();

  const showSearch =
    showAllItems ||
    catalogCount > SEARCH_THRESHOLD ||
    focusedSectionId !== null;
  const visibleSections = focusedSectionId
    ? directorySections.filter((section) => section.id === focusedSectionId)
    : directorySections;
  const showConnected =
    connectors.length > 0 &&
    (focusedSectionId === null || focusedSectionId === "connected");
  const hasVisibleResults = showConnected || visibleSections.length > 0;

  return (
    <div className="space-y-5">
      {error ? (
        <Alert variant="destructive" className="pr-9">
          <AlertCircle className="size-4" />
          <AlertDescription>{error}</AlertDescription>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="absolute right-2 top-2 rounded-full text-destructive hover:bg-destructive/15 hover:text-destructive"
          >
            <X className="size-3.5" />
          </Button>
        </Alert>
      ) : null}

      {activeSetupItem ? (
        <ConnectorSetupForm
          key={activeSetupItem.providerId}
          catalogItem={activeSetupItem}
          oauthCallbackUrl={oauthCallbackUrl}
          isServerOAuthPreconfigured={preconfiguredOAuthProviders.has(
            activeSetupItem.providerId,
          )}
          isSubmitting={isSubmitting}
          onCancel={closeSetupForm}
          onError={setError}
          onSubmit={handleCreateConnector}
        />
      ) : isLoading ? (
        <ConnectorDirectorySkeleton />
      ) : (
        <div className="space-y-6">
          {showSearch ? (
            <div className="relative px-2">
              <Search className="pointer-events-none absolute left-5 top-1/2 size-4 -translate-y-1/2 text-gemini-text-subtle" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search connectors..."
                aria-label="Search connectors"
                className="h-9 rounded-xl border-gemini-border/80 bg-gemini-bg/70 pl-9 pr-8 text-sm text-gemini-text placeholder:text-gemini-text-subtle focus-visible:border-gemini-accent focus-visible:ring-0"
              />
              {searchQuery ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full text-gemini-text-subtle hover:text-gemini-text"
                >
                  <X className="size-3.5" />
                </Button>
              ) : null}
            </div>
          ) : null}

          {showConnected ? (
            <ConnectorSection
              title="Connected"
              isFocused={focusedSectionId === "connected"}
              onToggleFocus={() =>
                setFocusedSectionId((prev) =>
                  prev === "connected" ? null : "connected",
                )
              }
            >
              {connectors.map((connector) => (
                <ConnectedMcpRow
                  key={connector.id}
                  connector={connector}
                  isOauthBusy={oauthBusyId === connector.id}
                  isRefreshing={refreshingConnectorId === connector.id}
                  isBusy={busyConnectorIds.has(connector.id)}
                  onOAuth={handleOAuthConnect}
                  onRefresh={handleRefresh}
                  onDelete={handleDelete}
                  onToggleEnabled={handleToggleEnabled}
                />
              ))}
            </ConnectorSection>
          ) : null}

          {visibleSections.map((section) => {
            const isFocused = focusedSectionId === section.id;
            const items =
              showAllItems || isFocused
                ? section.items
                : section.items.slice(0, SECTION_OVERVIEW_LIMIT);

            return (
              <ConnectorSection
                key={section.id}
                title={section.title}
                isFocused={isFocused}
                onToggleFocus={() =>
                  setFocusedSectionId((prev) =>
                    prev === section.id ? null : section.id,
                  )
                }
              >
                {items.map((item) => (
                  <UnconnectedMcpRow
                    key={item.providerId}
                    item={item}
                    onConnect={openProviderSetup}
                  />
                ))}
              </ConnectorSection>
            );
          })}

          {!hasVisibleResults ? (
            <div className="space-y-2 py-6 text-center">
              <p className="text-xs text-gemini-text-subtle">
                No matching connectors found.
              </p>
              {focusedSectionId ? (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setFocusedSectionId(null)}
                  className="rounded-full text-xs text-gemini-accent"
                >
                  Show all sections
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
