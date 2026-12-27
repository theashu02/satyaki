"use client";

import { useCallback, useMemo, useState } from "react";
import type { McpConnectionPublic, McpProviderId } from "@satyaki/types";
import { useMcpConnectorsController } from "@/hooks/modalHooks/useMcpConnectorsController";
import {
  PLUGIN_DIRECTORY_SECTIONS,
  buildSkillsIndex,
  getPluginMeta,
  type LocalCustomPlugin,
  type PluginSectionId,
} from "@/components/gemini/views/plugins/pluginCatalogMeta";
import type {
  BreadcrumbItem,
  OwnershipFilter,
  PluginsTab,
} from "@/components/gemini/views/plugins/pluginsToolbar";

export function usePluginsView() {
  const controller = useMcpConnectorsController();
  const {
    catalog,
    allConnectors,
    activeSetupItem,
    deferredQuery,
    openProviderSetup,
    closeSetupForm,
  } = controller;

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
      if (existing) existing.push(conn);
      else map.set(conn.providerId, [conn]);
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

  const openManage = useCallback(() => {
    setSelectedSectionId(null);
    setIsManageOpen(true);
  }, []);

  const isSubView = Boolean(activeSetupItem) || isManageOpen || Boolean(selectedSectionMeta);

  const breadcrumbs = useMemo<BreadcrumbItem[]>(() => {
    const root: BreadcrumbItem = { label: "Plugins", onClick: resetToDirectory };
    if (isManageOpen && !activeSetupItem) return [root, { label: "Manage" }];
    if (selectedSectionMeta && activeSetupItem) {
      return [
        root,
        { label: selectedSectionMeta.title, onClick: closeSetupForm },
        { label: `Connect ${activeSetupItem.name}` },
      ];
    }
    if (selectedSectionMeta) return [root, { label: selectedSectionMeta.title }];
    if (activeSetupItem) return [root, { label: `Connect ${activeSetupItem.name}` }];
    return [root];
  }, [activeSetupItem, closeSetupForm, isManageOpen, resetToDirectory, selectedSectionMeta]);

  return {
    ...controller,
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
    showHeaderAndToolbar: !activeSetupItem && !isManageOpen,
    showToolbarRow: !activeSetupItem && !isManageOpen && !selectedSectionMeta && !isSearching,
    resetToDirectory,
    handleTabChange,
    handleAddCustomMcp,
    handleCreateLocalPlugin,
    openManage,
  };
}
