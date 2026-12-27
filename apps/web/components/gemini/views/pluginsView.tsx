"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { AlertCircle, ChevronRight, X } from "lucide-react";
import { Alert, AlertDescription } from "@repo/ui/alert";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type { McpConnectorCatalogItem } from "@satyaki/types";
import { getPluginPath } from "@/common/config/routes";
import { PLUGINS_VIEW_STYLES } from "@/css/views.styles";
import { usePluginsView } from "@/hooks/viewHooks/usePluginsView";
import { getConnectorStatusPresentation } from "@/lib/mcp/connectorViews";
import { PluginRowCard, PluginSquircleIcon } from "./plugins/pluginCard";
import {
  PLUGIN_DIRECTORY_SECTIONS,
  getPluginMeta,
  getSectionItems,
  type LocalCustomPlugin,
} from "./plugins/pluginCatalogMeta";
import { PluginsLoadError } from "./plugins/pluginsLoadError";
import {
  PluginsDirectorySkeleton,
  PluginSetupSkeleton,
  PluginDialogLoading,
} from "./plugins/pluginsLoading";
import { PluginsBreadcrumb, PluginsHeaderBar, PluginsToolbarRow } from "./plugins/pluginsToolbar";

const ConnectorSetupForm = dynamic(
  () => import("../modals/connectors/connectorSetupForm").then((mod) => mod.ConnectorSetupForm),
  { loading: PluginSetupSkeleton },
);
const PluginsManageView = dynamic(
  () => import("./plugins/pluginsManageView").then((mod) => mod.PluginsManageView),
  { loading: PluginsDirectorySkeleton },
);
const CreatePluginDialog = dynamic(
  () => import("./plugins/pluginsDialogs").then((mod) => mod.CreatePluginDialog),
  { ssr: false, loading: PluginDialogLoading },
);
const UploadArchiveDialog = dynamic(
  () => import("./plugins/pluginsDialogs").then((mod) => mod.UploadArchiveDialog),
  { ssr: false, loading: PluginDialogLoading },
);

export function PluginsView() {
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
    searchQuery,
    setSearchQuery,
    activeTab,
    ownershipFilter,
    setOwnershipFilter,
    selectedSectionMeta,
    setSelectedSectionId,
    isManageOpen,
    setIsManageOpen,
    localPlugins,
    isCreateDialogOpen,
    setIsCreateDialogOpen,
    isUploadDialogOpen,
    setIsUploadDialogOpen,
    catalogById,
    connectorsByProvider,
    isSearching,
    filteredCatalog,
    filteredLocalPlugins,
    filteredSkills,
    isSubView,
    breadcrumbs,
    showHeaderAndToolbar,
    showToolbarRow,
    openProviderSetup,
    closeSetupForm,
    handleCreateConnector,
    handleDirectOAuthConnect,
    handleOAuthConnect,
    handleToggleEnabled,
    handleDelete,
    handleRefresh,
    resetToDirectory,
    handleTabChange,
    handleAddCustomMcp,
    handleCreateLocalPlugin,
    openManage,
  } = usePluginsView();

  const renderCatalogCard = (item: McpConnectorCatalogItem, showPublisherInSubtitle: boolean) => {
    const meta = getPluginMeta(item);
    const instances = connectorsByProvider.get(item.providerId) ?? [];
    const primary = instances[0] ?? null;
    const statusDotClass = primary
      ? getConnectorStatusPresentation(primary.status).dotClass
      : undefined;
    const subtitle = showPublisherInSubtitle ? `${meta.publisher} · ${meta.tagline}` : meta.tagline;
    const isOAuthBusy =
      oauthBusyProviderId === item.providerId || instances.some((conn) => oauthBusyId === conn.id);

    return (
      <PluginRowCard
        key={item.providerId}
        providerId={item.providerId}
        catalogItem={item}
        title={item.name}
        subtitle={subtitle}
        detailHref={getPluginPath(item.providerId)}
        connected={instances.length > 0}
        isOAuthBusy={isOAuthBusy}
        statusDotClass={statusDotClass}
        onConnectOAuth={() => void handleDirectOAuthConnect(item)}
        onConnectSecretKey={() => {
          setIsManageOpen(false);
          openProviderSetup(item);
        }}
      />
    );
  };

  const renderLocalCard = (plugin: LocalCustomPlugin) => (
    <PluginRowCard
      key={plugin.id}
      providerId="custom"
      title={plugin.name}
      subtitle={`Draft · ${plugin.description}`}
      onOpenDetail={() => setIsCreateDialogOpen(true)}
    />
  );

  return (
    <div className={PLUGINS_VIEW_STYLES.root}>
      {isSubView ? (
        <div className={PLUGINS_VIEW_STYLES.breadcrumbWrap}>
          <PluginsBreadcrumb items={breadcrumbs} />
        </div>
      ) : null}

      <div
        className={cn(
          PLUGINS_VIEW_STYLES.scrollBase,
          !isSubView && PLUGINS_VIEW_STYLES.scrollTopPad,
        )}
      >
        <div className={PLUGINS_VIEW_STYLES.inner}>
          {error ? (
            <Alert variant="destructive" className={PLUGINS_VIEW_STYLES.errorAlert}>
              <AlertCircle className={PLUGINS_VIEW_STYLES.alertIcon} />
              <AlertDescription>{error}</AlertDescription>
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className={PLUGINS_VIEW_STYLES.dismissBtn}
              >
                <X className={PLUGINS_VIEW_STYLES.dismissIcon} />
              </Button>
            </Alert>
          ) : null}

          {showHeaderAndToolbar ? (
            <PluginsHeaderBar
              activeTab={activeTab}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onCreatePlugin={() => setIsCreateDialogOpen(true)}
              onUploadArchive={() => setIsUploadDialogOpen(true)}
              onAddCustomMcp={handleAddCustomMcp}
            />
          ) : null}

          {showToolbarRow ? (
            <PluginsToolbarRow
              activeTab={activeTab}
              ownershipFilter={ownershipFilter}
              connectedCount={allConnectors.length}
              onTabChange={handleTabChange}
              onFilterChange={setOwnershipFilter}
              onOpenManage={openManage}
            />
          ) : null}

          {loadError ? (
            <PluginsLoadError onRetry={retryLoading} />
          ) : isLoading ? (
            <PluginsDirectorySkeleton />
          ) : activeSetupItem ? (
            <div className={PLUGINS_VIEW_STYLES.setupWrap}>
              <ConnectorSetupForm
                key={activeSetupItem.providerId}
                catalogItem={activeSetupItem}
                oauthCallbackUrl={oauthCallbackUrl}
                isServerOAuthPreconfigured={preconfiguredOAuthProviders.has(
                  activeSetupItem.providerId,
                )}
                isSubmitting={isSubmitting}
                excludeOAuthPresets
                onCancel={closeSetupForm}
                onError={setError}
                onSubmit={handleCreateConnector}
              />
            </div>
          ) : isManageOpen ? (
            <PluginsManageView
              connectors={allConnectors}
              oauthBusyId={oauthBusyId}
              refreshingConnectorId={refreshingConnectorId}
              busyConnectorIds={busyConnectorIds}
              onOAuth={handleOAuthConnect}
              onRefresh={handleRefresh}
              onDelete={handleDelete}
              onToggleEnabled={handleToggleEnabled}
              onBrowseDirectory={resetToDirectory}
            />
          ) : activeTab === "skills" ? (
            filteredSkills.length === 0 ? (
              <p className={PLUGINS_VIEW_STYLES.emptyText}>No skills found</p>
            ) : (
              <div className={PLUGINS_VIEW_STYLES.gridTop}>
                {filteredSkills.map((skill) => (
                  <Link
                    key={skill.id}
                    href={getPluginPath(skill.providerId)}
                    prefetch={false}
                    className={PLUGINS_VIEW_STYLES.skillLink}
                  >
                    <PluginSquircleIcon providerId={skill.providerId} size="md" />
                    <span className={PLUGINS_VIEW_STYLES.skillTextWrap}>
                      <span className={PLUGINS_VIEW_STYLES.skillName}>{skill.name}</span>
                      <span className={PLUGINS_VIEW_STYLES.skillDesc}>{skill.description}</span>
                    </span>
                  </Link>
                ))}
              </div>
            )
          ) : isSearching ? (
            filteredCatalog.length === 0 && filteredLocalPlugins.length === 0 ? (
              <p className={PLUGINS_VIEW_STYLES.emptyText}>No plugins found</p>
            ) : (
              <div className={PLUGINS_VIEW_STYLES.gridTop}>
                {filteredCatalog.map((item) => renderCatalogCard(item, true))}
                {filteredLocalPlugins.map(renderLocalCard)}
              </div>
            )
          ) : selectedSectionMeta ? (
            <section className={PLUGINS_VIEW_STYLES.sectionSpaced}>
              <h2 className={PLUGINS_VIEW_STYLES.sectionHeading}>{selectedSectionMeta.title}</h2>
              <div className={PLUGINS_VIEW_STYLES.grid}>
                {getSectionItems(selectedSectionMeta.id, catalog, catalogById).map((item) =>
                  renderCatalogCard(item, false),
                )}
              </div>
            </section>
          ) : ownershipFilter === "mine" ? (
            <section className={PLUGINS_VIEW_STYLES.sectionMine}>
              <h2 className={PLUGINS_VIEW_STYLES.sectionHeading}>Created by you</h2>
              <div className={PLUGINS_VIEW_STYLES.grid}>
                {filteredLocalPlugins.map(renderLocalCard)}
                {filteredCatalog.map((item) => renderCatalogCard(item, false))}
              </div>
              {filteredCatalog.length === 0 && filteredLocalPlugins.length === 0 ? (
                <p className={PLUGINS_VIEW_STYLES.emptyMineText}>
                  No custom plugins yet. Use Add to create or connect one.
                </p>
              ) : null}
            </section>
          ) : (
            <div className={PLUGINS_VIEW_STYLES.sectionsList}>
              {PLUGIN_DIRECTORY_SECTIONS.map((section) => {
                const sectionItems = getSectionItems(section.id, catalog, catalogById);
                if (sectionItems.length === 0) return null;

                return (
                  <section key={section.id} className={PLUGINS_VIEW_STYLES.sectionGroup}>
                    <button
                      onClick={() => setSelectedSectionId(section.id)}
                      className={PLUGINS_VIEW_STYLES.sectionBtn}
                    >
                      <span>{section.title}</span>
                      <ChevronRight
                        aria-hidden="true"
                        className={PLUGINS_VIEW_STYLES.sectionChevron}
                      />
                    </button>

                    <div className={PLUGINS_VIEW_STYLES.grid}>
                      {sectionItems.map((item) => renderCatalogCard(item, false))}
                    </div>
                  </section>
                );
              })}

              {localPlugins.length > 0 ? (
                <section className={PLUGINS_VIEW_STYLES.sectionGroup}>
                  <h2 className={PLUGINS_VIEW_STYLES.sectionHeading}>Created by you</h2>
                  <div className={PLUGINS_VIEW_STYLES.grid}>
                    {localPlugins.map(renderLocalCard)}
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </div>

        {isCreateDialogOpen ? (
          <CreatePluginDialog
            open={isCreateDialogOpen}
            onOpenChange={setIsCreateDialogOpen}
            onCreateLocal={handleCreateLocalPlugin}
            onOpenCustomMcp={handleAddCustomMcp}
          />
        ) : null}

        {isUploadDialogOpen ? (
          <UploadArchiveDialog
            open={isUploadDialogOpen}
            onOpenChange={setIsUploadDialogOpen}
            onCreateLocal={handleCreateLocalPlugin}
          />
        ) : null}
      </div>
    </div>
  );
}
