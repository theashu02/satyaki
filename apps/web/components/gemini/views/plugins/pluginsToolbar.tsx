"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ListFilter,
  PlusSquare,
  Search,
  Server,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";
import { PLUGINS_TOOLBAR_STYLES } from "@/css/views.styles";

export type PluginsTab = "plugins" | "skills";
export type OwnershipFilter = "all" | "mine";

export interface BreadcrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
}

const TAB_OPTIONS = [
  { id: "plugins", label: "Plugins" },
  { id: "skills", label: "Skills" },
] as const;

export function PluginsBreadcrumb({ items }: { items: readonly BreadcrumbItem[] }) {
  return (
    <nav className={PLUGINS_TOOLBAR_STYLES.breadcrumbNav}>
      {items.map((crumb, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${crumb.label}-${idx}`} className={PLUGINS_TOOLBAR_STYLES.crumbItem}>
            {idx > 0 ? (
              <ChevronRight aria-hidden="true" className={PLUGINS_TOOLBAR_STYLES.crumbChevron} />
            ) : null}
            {!isLast && crumb.href ? (
              <Link href={crumb.href} className={PLUGINS_TOOLBAR_STYLES.crumbLink}>
                {crumb.label}
              </Link>
            ) : !isLast && crumb.onClick ? (
              <Button
                variant="ghost"
                onClick={crumb.onClick}
                className={PLUGINS_TOOLBAR_STYLES.crumbBtn}
              >
                {crumb.label}
              </Button>
            ) : (
              <span
                className={cn(
                  PLUGINS_TOOLBAR_STYLES.crumbText,
                  isLast && PLUGINS_TOOLBAR_STYLES.crumbActive,
                )}
              >
                {crumb.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

interface PluginsHeaderBarProps {
  activeTab: PluginsTab;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onCreatePlugin: () => void;
  onUploadArchive: () => void;
  onAddCustomMcp: () => void;
}

export function PluginsHeaderBar({
  activeTab,
  searchQuery,
  onSearchChange,
  onCreatePlugin,
  onUploadArchive,
  onAddCustomMcp,
}: PluginsHeaderBarProps) {
  const isSkills = activeTab === "skills";

  return (
    <div className={PLUGINS_TOOLBAR_STYLES.headerRow}>
      <h1 className={PLUGINS_TOOLBAR_STYLES.headerTitle}>Plugins</h1>

      <div className={PLUGINS_TOOLBAR_STYLES.headerActions}>
        <div className={PLUGINS_TOOLBAR_STYLES.searchBox}>
          <Search className={PLUGINS_TOOLBAR_STYLES.searchIcon} />
          <input
            id="plugins-search"
            name="search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={isSkills ? "Search skills" : "Search plugins"}
            aria-label={isSkills ? "Search skills" : "Search plugins. Results update as you type"}
            className={PLUGINS_TOOLBAR_STYLES.searchInput}
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className={PLUGINS_TOOLBAR_STYLES.clearBtn}
            >
              <X className={PLUGINS_TOOLBAR_STYLES.clearIcon} />
            </button>
          ) : null}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button type="button" aria-label="Add" className={PLUGINS_TOOLBAR_STYLES.addBtn}>
                <span>Add</span>
                <ChevronDown className={PLUGINS_TOOLBAR_STYLES.addChevron} />
              </Button>
            }
          />
          <DropdownMenuContent
            align="end"
            sideOffset={6}
            className={PLUGINS_TOOLBAR_STYLES.addMenu}
          >
            <DropdownMenuItem
              onClick={onCreatePlugin}
              className={PLUGINS_TOOLBAR_STYLES.addMenuItem}
            >
              <PlusSquare className={PLUGINS_TOOLBAR_STYLES.addMenuIcon} />
              <span>Create plugin</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={onUploadArchive}
              className={PLUGINS_TOOLBAR_STYLES.addMenuItem}
            >
              <Upload className={PLUGINS_TOOLBAR_STYLES.addMenuIcon} />
              <span>Upload plugin archive</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={onAddCustomMcp}
              className={PLUGINS_TOOLBAR_STYLES.addMenuItem}
            >
              <Server className={PLUGINS_TOOLBAR_STYLES.addMenuIcon} />
              <span>Add custom MCP server</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

interface PluginsToolbarRowProps {
  activeTab: PluginsTab;
  ownershipFilter: OwnershipFilter;
  connectedCount: number;
  onTabChange: (tab: PluginsTab) => void;
  onFilterChange: (filter: OwnershipFilter) => void;
  onOpenManage: () => void;
}

export function PluginsToolbarRow({
  activeTab,
  ownershipFilter,
  connectedCount,
  onTabChange,
  onFilterChange,
  onOpenManage,
}: PluginsToolbarRowProps) {
  return (
    <div className={PLUGINS_TOOLBAR_STYLES.toolbarRow}>
      <div
        role="tablist"
        aria-label="Browse plugins or skills"
        className={PLUGINS_TOOLBAR_STYLES.tabList}
      >
        {TAB_OPTIONS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                PLUGINS_TOOLBAR_STYLES.tabBtn,
                selected ? PLUGINS_TOOLBAR_STYLES.tabActive : PLUGINS_TOOLBAR_STYLES.tabIdle,
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "plugins" ? (
        <div className={PLUGINS_TOOLBAR_STYLES.toolbarRight}>
          <Button
            type="button"
            variant="ghost"
            onClick={onOpenManage}
            className={PLUGINS_TOOLBAR_STYLES.manageBtn}
          >
            <span>Manage{connectedCount > 0 ? ` (${connectedCount})` : ""}</span>
            <ArrowUpRight className={PLUGINS_TOOLBAR_STYLES.manageIcon} />
          </Button>

          <span aria-hidden="true" className={PLUGINS_TOOLBAR_STYLES.divider} />

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Filter by ownership"
                  className={PLUGINS_TOOLBAR_STYLES.filterBtn}
                >
                  <ListFilter className={PLUGINS_TOOLBAR_STYLES.filterIcon} />
                  {ownershipFilter !== "all" ? (
                    <span aria-hidden="true" className={PLUGINS_TOOLBAR_STYLES.filterDot} />
                  ) : null}
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className={PLUGINS_TOOLBAR_STYLES.filterMenu}
            >
              <DropdownMenuRadioGroup
                value={ownershipFilter}
                onValueChange={(val) => onFilterChange(val as OwnershipFilter)}
              >
                <DropdownMenuRadioItem value="all" className={PLUGINS_TOOLBAR_STYLES.filterItem}>
                  All
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="mine" className={PLUGINS_TOOLBAR_STYLES.filterItem}>
                  Created by you
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
    </div>
  );
}
