"use client";

import { AlertCircle, Search, X } from "lucide-react";
import { Alert, AlertDescription } from "@repo/ui/alert";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { MCP_CONNECTORS_PANEL_STYLES } from "@/css/modals.styles";
import { useMcpConnectorsController } from "@/hooks/modalHooks/useMcpConnectorsController";
import { ConnectedMcpRow, UnconnectedMcpRow } from "./connectorListRow";
import { ConnectorDirectorySkeleton, ConnectorSection } from "./connectorSection";
import { ConnectorSetupForm } from "./connectorSetupForm";

const SECTION_OVERVIEW_LIMIT = 6;
const SEARCH_THRESHOLD = 8;

export function McpConnectorsPanel({ showAllItems = false }: { showAllItems?: boolean }) {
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

  const showSearch = showAllItems || catalogCount > SEARCH_THRESHOLD || focusedSectionId !== null;
  const visibleSections = focusedSectionId
    ? directorySections.filter((section) => section.id === focusedSectionId)
    : directorySections;
  const showConnected =
    connectors.length > 0 && (focusedSectionId === null || focusedSectionId === "connected");
  const hasVisibleResults = showConnected || visibleSections.length > 0;

  return (
    <div className={MCP_CONNECTORS_PANEL_STYLES.root}>
      {error ? (
        <Alert variant="destructive" className={MCP_CONNECTORS_PANEL_STYLES.errorAlert}>
          <AlertCircle className={MCP_CONNECTORS_PANEL_STYLES.alertIcon} />
          <AlertDescription>{error}</AlertDescription>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className={MCP_CONNECTORS_PANEL_STYLES.dismissBtn}
          >
            <X className={MCP_CONNECTORS_PANEL_STYLES.smallIcon} />
          </Button>
        </Alert>
      ) : null}

      {activeSetupItem ? (
        <ConnectorSetupForm
          key={activeSetupItem.providerId}
          catalogItem={activeSetupItem}
          oauthCallbackUrl={oauthCallbackUrl}
          isServerOAuthPreconfigured={preconfiguredOAuthProviders.has(activeSetupItem.providerId)}
          isSubmitting={isSubmitting}
          onCancel={closeSetupForm}
          onError={setError}
          onSubmit={handleCreateConnector}
        />
      ) : isLoading ? (
        <ConnectorDirectorySkeleton />
      ) : (
        <div className={MCP_CONNECTORS_PANEL_STYLES.content}>
          {showSearch ? (
            <div className={MCP_CONNECTORS_PANEL_STYLES.searchWrap}>
              <Search className={MCP_CONNECTORS_PANEL_STYLES.searchIcon} />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search connectors..."
                aria-label="Search connectors"
                className={MCP_CONNECTORS_PANEL_STYLES.searchInput}
              />
              {searchQuery ? (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className={MCP_CONNECTORS_PANEL_STYLES.clearBtn}
                >
                  <X className={MCP_CONNECTORS_PANEL_STYLES.smallIcon} />
                </Button>
              ) : null}
            </div>
          ) : null}

          {showConnected ? (
            <ConnectorSection
              title="Connected"
              isFocused={focusedSectionId === "connected"}
              onToggleFocus={() =>
                setFocusedSectionId((prev) => (prev === "connected" ? null : "connected"))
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
                  setFocusedSectionId((prev) => (prev === section.id ? null : section.id))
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
            <div className={MCP_CONNECTORS_PANEL_STYLES.emptyState}>
              <p className={MCP_CONNECTORS_PANEL_STYLES.emptyText}>No matching connectors found.</p>
              {focusedSectionId ? (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setFocusedSectionId(null)}
                  className={MCP_CONNECTORS_PANEL_STYLES.resetBtn}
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
