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

export type PluginsTab = "plugins" | "skills";
export type OwnershipFilter = "all" | "mine";

export interface BreadcrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
}

export function PluginsBreadcrumb({
  items,
}: {
  items: readonly BreadcrumbItem[];
}) {
  return (
    <nav
      className="mb-3 flex flex-wrap items-center gap-1 text-sm text-gemini-text-subtle"
    >
      {items.map((crumb, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span
            key={`${crumb.label}-${idx}`}
            className="inline-flex items-center gap-1"
          >
            {idx > 0 ? (
              <ChevronRight aria-hidden="true" className="size-3.5 opacity-60" />
            ) : null}
            {!isLast && crumb.href ? (
              <Link
                href={crumb.href}
                className="rounded-md px-1 py-0.5 transition-colors hover:bg-gemini-surface-hover hover:text-gemini-text"
              >
                {crumb.label}
              </Link>
            ) : !isLast && crumb.onClick ? (
              <Button
                type="button"
                variant="ghost"
                onClick={crumb.onClick}
                className="h-auto rounded-md px-1 py-0.5 text-sm font-normal text-gemini-text-subtle transition-colors hover:bg-gemini-surface-hover hover:text-gemini-text"
              >
                {crumb.label}
              </Button>
            ) : (
              <span
                className={cn(
                  "px-1 py-0.5",
                  isLast && "font-medium text-gemini-text",
                )}
                aria-current={isLast ? "page" : undefined}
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
  const placeholder =
    activeTab === "skills" ? "Search skills" : "Search plugins";

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-3">
      <h1 className="flex h-9 items-center text-[24px] font-medium leading-[1.2] tracking-[-0.015em] text-gemini-text">
        Plugins
      </h1>

      <div className="flex w-full items-center gap-3 sm:w-auto">
        <div className="relative flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full border border-gemini-border bg-transparent px-3 transition-colors focus-within:border-gemini-outline sm:w-60 sm:flex-none">
          <Search
            aria-hidden="true"
            className="size-4 shrink-0 text-gemini-text-subtle"
          />
          <input
            id="plugins-search"
            name="search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={placeholder}
            aria-label={
              activeTab === "skills"
                ? "Search skills"
                : "Search plugins. Results update as you type"
            }
            className="w-full min-w-0 border-0 bg-transparent text-sm leading-5 text-gemini-text placeholder:text-gemini-text-subtle focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="flex size-5 shrink-0 items-center justify-center rounded-full bg-gemini-text-subtle/25 text-gemini-text transition-colors hover:bg-gemini-text-subtle/40"
            >
              <X className="size-3" />
            </button>
          ) : null}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                aria-label="Add"
                className="h-9 shrink-0 gap-1 rounded-full bg-button-primary pl-3 pr-2 text-sm font-normal text-button-primary-foreground hover:bg-button-primary/90"
              >
                <span>Add</span>
                <ChevronDown className="size-4 opacity-80" />
              </Button>
            }
          />
          <DropdownMenuContent
            align="end"
            sideOffset={6}
            className="w-56 rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated p-1.5 shadow-xl ring-0"
          >
            <DropdownMenuItem
              onClick={onCreatePlugin}
              className="gap-2.5 rounded-xl px-3 py-2 text-sm text-gemini-text focus:bg-gemini-surface-hover"
            >
              <PlusSquare className="size-4 text-gemini-text-muted" />
              <span>Create plugin</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={onUploadArchive}
              className="gap-2.5 rounded-xl px-3 py-2 text-sm text-gemini-text focus:bg-gemini-surface-hover"
            >
              <Upload className="size-4 text-gemini-text-muted" />
              <span>Upload plugin archive</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={onAddCustomMcp}
              className="gap-2.5 rounded-xl px-3 py-2 text-sm text-gemini-text focus:bg-gemini-surface-hover"
            >
              <Server className="size-4 text-gemini-text-muted" />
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
    <div className="flex items-center justify-between gap-4 pb-2">
      <div
        role="tablist"
        aria-label="Browse plugins or skills"
        className="flex items-center gap-1"
      >
        {(
          [
            { id: "plugins", label: "Plugins" },
            { id: "skills", label: "Skills" },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                "flex h-9 items-center rounded-full px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none",
                selected
                  ? "bg-gemini-surface-hover text-gemini-text"
                  : "text-gemini-text-muted hover:text-gemini-text",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "plugins" ? (
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            onClick={onOpenManage}
            className="h-9 gap-1 rounded-full px-3 text-sm font-normal text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
          >
            <span>
              Manage{connectedCount > 0 ? ` (${connectedCount})` : ""}
            </span>
            <ArrowUpRight className="size-3.5" />
          </Button>

          <span
            aria-hidden="true"
            className="h-4 w-px bg-gemini-border"
          />

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Filter by ownership"
                  className="relative size-9 rounded-full text-gemini-text-subtle hover:bg-gemini-surface-hover hover:text-gemini-text"
                >
                  <ListFilter className="size-4" />
                  {ownershipFilter !== "all" ? (
                    <span
                      aria-hidden="true"
                      className="absolute right-2 top-2 size-1.5 rounded-full bg-gemini-accent"
                    />
                  ) : null}
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className="w-44 rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated p-1.5 shadow-xl ring-0"
            >
              <DropdownMenuRadioGroup
                value={ownershipFilter}
                onValueChange={(val) => onFilterChange(val as OwnershipFilter)}
              >
                <DropdownMenuRadioItem
                  value="all"
                  className="rounded-xl px-3 py-2 text-sm text-gemini-text focus:bg-gemini-surface-hover"
                >
                  All
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem
                  value="mine"
                  className="rounded-xl px-3 py-2 text-sm text-gemini-text focus:bg-gemini-surface-hover"
                >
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
