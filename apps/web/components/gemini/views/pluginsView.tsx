"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { AlertCircle, ChevronRight, X } from "lucide-react";
import { Alert, AlertDescription } from "@repo/ui/alert";
import { Button } from "@repo/ui/button";
import type { McpConnectionPublic, McpConnectorCatalogItem, McpProviderId } from "@satyaki/types";
import { getPluginPath } from "@/common/config/routes";
import { getConnectorStatusPresentation } from "@/lib/mcp/connectorViews";
import { useMcpConnectorsController } from "../modals/connectors/useMcpConnectorsController";
import { PluginRowCard, PluginSquircleIcon } from "./plugins/pluginCard";
import {
  PLUGIN_DIRECTORY_SECTIONS,
  buildSkillsIndex,
  getPluginMeta,
  getSectionItems,
  type LocalCustomPlugin,
  type PluginSectionId,
} from "./plugins/pluginCatalogMeta";
import { PluginsLoadError } from "./plugins/pluginsLoadError";
import {
  PluginsDirectorySkeleton,
  PluginSetupSkeleton,
  PluginDialogLoading,
} from "./plugins/pluginsLoading";
import {
  PluginsBreadcrumb,
  PluginsHeaderBar,
  PluginsToolbarRow,
  type BreadcrumbItem,
  type OwnershipFilter,
  type PluginsTab,
} from "./plugins/pluginsToolbar";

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
    deferredQuery,
    setSearchQuery,
    openProviderSetup,
    closeSetupForm,
    handleCreateConnector,
    handleDirectOAuthConnect,
    handleOAuthConnect,
    handleToggleEnabled,
    handleDelete,
    handleRefresh,
  } = useMcpConnectorsController();

  const [activeTab, setActiveTab] = useState<PluginsTab>("plugins");
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>("all");
  const [selectedSectionId, setSelectedSectionId] = useState<PluginSectionId | null>(null);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [localPlugins, setLocalPlugins] = useState<LocalCustomPlugin[]>([]);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);

  const catalogById = useMemo(
    () => new Map(catalog.map((item) => [item.providerId, item])),
    [catalog],
  );

  const connectorsByProvider = useMemo(() => {
    const map = new Map<McpProviderId, McpConnectionPublic[]>();
    for (const conn of allConnectors) {
      const existing = map.get(conn.providerId);
      if (existing) {
        existing.push(conn);
      } else {
        map.set(conn.providerId, [conn]);
      }
    }
    return map;
  }, [allConnectors]);

  const selectedSectionMeta = useMemo(
    () =>
      selectedSectionId
        ? (PLUGIN_DIRECTORY_SECTIONS.find((s) => s.id === selectedSectionId) ?? null)
        : null,
    [selectedSectionId],
  );

  const normalizedQuery = deferredQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const filteredCatalog = useMemo(() => {
    const base =
      ownershipFilter === "mine" ? catalog.filter((item) => item.providerId === "custom") : catalog;
    if (!normalizedQuery) return base;
    return base.filter((item) => {
      const meta = getPluginMeta(item);
      return (
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.description.toLowerCase().includes(normalizedQuery) ||
        meta.publisher.toLowerCase().includes(normalizedQuery) ||
        meta.tagline.toLowerCase().includes(normalizedQuery) ||
        meta.categoryLabel.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [catalog, normalizedQuery, ownershipFilter]);

  const filteredLocalPlugins = useMemo(() => {
    if (!normalizedQuery) return localPlugins;
    return localPlugins.filter(
      (plugin) =>
        plugin.name.toLowerCase().includes(normalizedQuery) ||
        plugin.description.toLowerCase().includes(normalizedQuery),
    );
  }, [localPlugins, normalizedQuery]);

  const allSkills = useMemo(() => buildSkillsIndex(catalog), [catalog]);
  const filteredSkills = useMemo(() => {
    if (!normalizedQuery) return allSkills;
    return allSkills.filter(
      (skill) =>
        skill.name.toLowerCase().includes(normalizedQuery) ||
        skill.description.toLowerCase().includes(normalizedQuery) ||
        skill.providerId.toLowerCase().includes(normalizedQuery),
    );
  }, [allSkills, normalizedQuery]);

  const resetToDirectory = useCallback(() => {
    closeSetupForm();
    setSelectedSectionId(null);
    setIsManageOpen(false);
  }, [closeSetupForm]);

  const handleTabChange = useCallback(
    (tab: PluginsTab) => {
      setActiveTab(tab);
      setIsManageOpen(false);
      setSelectedSectionId(null);
      closeSetupForm();
    },
    [closeSetupForm],
  );

  const handleAddCustomMcp = useCallback(() => {
    const customItem = catalog.find((item) => item.providerId === "custom");
    if (!customItem) return;
    setIsManageOpen(false);
    openProviderSetup(customItem);
  }, [catalog, openProviderSetup]);

  const handleCreateLocalPlugin = useCallback((plugin: LocalCustomPlugin) => {
    setLocalPlugins((prev) => [plugin, ...prev]);
    setActiveTab("plugins");
    setOwnershipFilter("mine");
    setSelectedSectionId(null);
    setIsManageOpen(false);
  }, []);

  const isSubView = Boolean(activeSetupItem) || isManageOpen || Boolean(selectedSectionMeta);

  const breadcrumbs = useMemo<BreadcrumbItem[]>(() => {
    const crumbs: BreadcrumbItem[] = [{ label: "Plugins", onClick: resetToDirectory }];
    if (isManageOpen && !activeSetupItem) {
      crumbs.push({ label: "Manage" });
      return crumbs;
    }
    if (selectedSectionMeta && activeSetupItem) {
      crumbs.push({
        label: selectedSectionMeta.title,
        onClick: closeSetupForm,
      });
    } else if (selectedSectionMeta) {
      crumbs.push({ label: selectedSectionMeta.title });
      return crumbs;
    }
    if (activeSetupItem) {
      crumbs.push({ label: `Connect ${activeSetupItem.name}` });
    }
    return crumbs;
  }, [activeSetupItem, closeSetupForm, isManageOpen, resetToDirectory, selectedSectionMeta]);

  const showHeaderAndToolbar = !activeSetupItem && !isManageOpen;
  const showToolbarRow = showHeaderAndToolbar && !selectedSectionMeta && !isSearching;

  const renderCatalogCard = (item: McpConnectorCatalogItem, showPublisherInSubtitle: boolean) => {
    const meta = getPluginMeta(item);
    const instances = connectorsByProvider.get(item.providerId) ?? [];
    const primary = instances[0] ?? null;
    const isConnected = instances.length > 0;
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
        connected={isConnected}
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {isSubView ? (
        <div className="shrink-0 px-4 pt-2 sm:px-5 sm:pt-3">
          <PluginsBreadcrumb items={breadcrumbs} />
        </div>
      ) : null}

      <div
        className={
          isSubView
            ? "gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-16 sm:px-5"
            : "gemini-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-16 sm:px-5 sm:pt-3"
        }
      >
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
            onOpenManage={() => {
              setSelectedSectionId(null);
              setIsManageOpen(true);
            }}
          />
        ) : null}

        {loadError ? (
          <PluginsLoadError onRetry={retryLoading} />
        ) : isLoading ? (
          <PluginsDirectorySkeleton />
        ) : activeSetupItem ? (
          <div className="pt-2">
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
            <p className="text-gemini-text-subtle py-16 text-center text-sm">No skills found</p>
          ) : (
            <div className="-mx-2 grid grid-cols-1 gap-x-6 gap-y-1 pt-4 sm:grid-cols-2">
              {filteredSkills.map((skill) => (
                <Link
                  key={skill.id}
                  href={getPluginPath(skill.providerId)}
                  className="hover:bg-gemini-surface-hover focus-visible:ring-ring/60 flex min-h-16 items-center gap-3 rounded-2xl p-2 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:outline-none motion-reduce:transition-none"
                >
                  <PluginSquircleIcon providerId={skill.providerId} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="text-gemini-text block truncate text-[15px] leading-6 font-medium">
                      {skill.name}
                    </span>
                    <span className="text-gemini-text-subtle block truncate text-[13.5px] leading-[1.45]">
                      {skill.description}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          )
        ) : isSearching ? (
          filteredCatalog.length === 0 && filteredLocalPlugins.length === 0 ? (
            <p className="text-gemini-text-subtle py-16 text-center text-sm">No plugins found</p>
          ) : (
            <div className="-mx-2 grid grid-cols-1 gap-x-6 gap-y-1 pt-4 sm:grid-cols-2">
              {filteredCatalog.map((item) => renderCatalogCard(item, true))}
              {filteredLocalPlugins.map((plugin) => (
                <PluginRowCard
                  key={plugin.id}
                  providerId="custom"
                  title={plugin.name}
                  subtitle={`Draft · ${plugin.description}`}
                  onOpenDetail={() => setIsCreateDialogOpen(true)}
                />
              ))}
            </div>
          )
        ) : selectedSectionMeta ? (
          <section className="space-y-4 pt-3">
            <h2 className="text-gemini-text text-[18px] leading-6 font-medium">
              {selectedSectionMeta.title}
            </h2>
            <div className="-mx-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
              {getSectionItems(selectedSectionMeta.id, catalog, catalogById).map((item) =>
                renderCatalogCard(item, false),
              )}
            </div>
          </section>
        ) : ownershipFilter === "mine" ? (
          <section className="space-y-4 pt-5">
            <h2 className="text-gemini-text text-[18px] leading-6 font-medium">Created by you</h2>
            <div className="-mx-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
              {filteredLocalPlugins.map((plugin) => (
                <PluginRowCard
                  key={plugin.id}
                  providerId="custom"
                  title={plugin.name}
                  subtitle={`Draft · ${plugin.description}`}
                  onOpenDetail={() => setIsCreateDialogOpen(true)}
                />
              ))}
              {filteredCatalog.map((item) => renderCatalogCard(item, false))}
            </div>
            {filteredCatalog.length === 0 && filteredLocalPlugins.length === 0 ? (
              <p className="text-gemini-text-subtle py-12 text-center text-sm">
                No custom plugins yet. Use Add to create or connect one.
              </p>
            ) : null}
          </section>
        ) : (
          <div className="space-y-8 pt-5">
            {PLUGIN_DIRECTORY_SECTIONS.map((section) => {
              const sectionItems = getSectionItems(section.id, catalog, catalogById);
              if (sectionItems.length === 0) return null;

              return (
                <section key={section.id} className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setSelectedSectionId(section.id)}
                    className="group text-gemini-text hover:text-gemini-text/80 focus-visible:ring-ring/60 -mx-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[18px] leading-6 font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span>{section.title}</span>
                    <ChevronRight
                      aria-hidden="true"
                      className="text-gemini-text-subtle size-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
                    />
                  </button>

                  <div className="-mx-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                    {sectionItems.map((item) => renderCatalogCard(item, false))}
                  </div>
                </section>
              );
            })}

            {localPlugins.length > 0 ? (
              <section className="space-y-3">
                <h2 className="text-gemini-text text-[18px] leading-6 font-medium">
                  Created by you
                </h2>
                <div className="-mx-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                  {localPlugins.map((plugin) => (
                    <PluginRowCard
                      key={plugin.id}
                      providerId="custom"
                      title={plugin.name}
                      subtitle={`Draft · ${plugin.description}`}
                      onOpenDetail={() => setIsCreateDialogOpen(true)}
                    />
                  ))}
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
