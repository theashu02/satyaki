"use client";

import { memo } from "react";
import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import {
  BookMarked,
  Clock,
  GraduationCap,
  ImagePlus,
  LayoutGrid,
  MoreHorizontal,
  PanelLeft,
  PanelLeftClose,
  Search,
  Sparkles,
  SquarePen,
} from "lucide-react";
import { Button, buttonVariants } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES } from "@/lib/routes";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { startNewChatThunk } from "@/store/workspaceThunks";
import {
  setMobileSidebarOpen,
  setSearchOpen,
  setSettingsTab,
  toggleDesktopSidebar,
} from "@/store/workspaceUiSlice";
import { GeminiSparkleIcon, GemIcon } from "./geminiIcons";
import { TooltipIconButton } from "./shared/tooltipIconButton";
import { SidebarChatsList } from "./sidebar/sidebarChatsList";
import { SidebarFooter } from "./sidebar/sidebarFooter";
import { SidebarRailButton } from "./sidebar/sidebarRailButton";

const NAV_DESTINATIONS: ReadonlyArray<{
  segment: string;
  href: string;
  label: string;
  Icon: typeof LayoutGrid;
}> = [
  { segment: "library", href: APP_ROUTES.library, label: "Library", Icon: LayoutGrid },
  { segment: "image", href: APP_ROUTES.image, label: "Images", Icon: ImagePlus },
  { segment: "scheduled", href: APP_ROUTES.scheduled, label: "Scheduled", Icon: Clock },
  { segment: "students", href: APP_ROUTES.students, label: "Students", Icon: GraduationCap },
];

const SidebarContent = memo(function SidebarContent({
  expanded,
  isMobile,
}: {
  expanded: boolean;
  isMobile: boolean;
}) {
  const dispatch = useAppDispatch();
  const segment = useSelectedLayoutSegment();
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );

  const isZeroStateActive = segment === null && activeConversationId === null;

  const closeMobileIfNeeded = () => {
    if (isMobile) {
      dispatch(setMobileSidebarOpen(false));
    }
  };

  const handleNewChat = () => {
    dispatch(startNewChatThunk());
    closeMobileIfNeeded();
  };

  return (
    <div className="flex h-full flex-col border-r border-gemini-border/60 bg-gemini-sidebar text-gemini-text select-none">
      {/* Top Sparkle / Search / Expand-Collapse Row (lr26) */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center",
          expanded ? "justify-between px-3" : "justify-center px-2",
        )}
      >
        {expanded ? (
          <>
            <Link
              href={APP_ROUTES.chat}
              onClick={handleNewChat}
              aria-label="Satyaki – new chat"
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "h-auto gap-2.5 rounded-full px-2 py-1.5 font-normal hover:bg-gemini-surface-hover",
              )}
            >
              <GeminiSparkleIcon className="size-6" />
              <span className="text-[19px] font-medium tracking-[-0.02em] text-gemini-text">
                Satyaki
              </span>
            </Link>

            <div className="flex items-center gap-0.5">
              <TooltipIconButton
                tooltip="Search chats (Ctrl+K)"
                tooltipSide="bottom"
                size="icon"
                onClick={() => {
                  dispatch(setSearchOpen(true));
                  closeMobileIfNeeded();
                }}
                aria-label="Search chats"
                className="size-9 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
              >
                <Search className="size-4.5" />
              </TooltipIconButton>

              <TooltipIconButton
                tooltip="Collapse sidebar"
                tooltipSide="bottom"
                size="icon"
                onClick={
                  isMobile
                    ? () => dispatch(setMobileSidebarOpen(false))
                    : () => dispatch(toggleDesktopSidebar())
                }
                aria-label="Collapse sidebar"
                className="size-9 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
              >
                <PanelLeftClose className="size-4.75" />
              </TooltipIconButton>
            </div>
          </>
        ) : (
          <TooltipIconButton
            tooltip="Open sidebar"
            tooltipSide="right"
            tooltipSideOffset={8}
            size="icon"
            onClick={() => dispatch(toggleDesktopSidebar())}
            aria-label="Open sidebar"
            className="group relative size-10 rounded-full hover:bg-gemini-surface-hover"
          >
            <GeminiSparkleIcon className="size-6 transition-opacity duration-150 group-hover:opacity-0" />
            <PanelLeft className="absolute size-5 text-gemini-text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
          </TooltipIconButton>
        )}
      </div>

      {/* Scrollable Rail Actions & Chats */}
      <div
        className={cn(
          "gemini-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-2",
          expanded ? "px-3" : "flex flex-col items-center gap-1 px-1 pt-1",
        )}
      >
        {expanded ? (
          <Link
            href={APP_ROUTES.chat}
            onClick={handleNewChat}
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "mb-1 h-10 w-full justify-start gap-3 rounded-full px-3.5 text-[13.5px] font-medium",
              isZeroStateActive
                ? "bg-gemini-surface-hover text-gemini-text"
                : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
            )}
          >
            <SquarePen className="size-4.5 shrink-0" />
            <span className="truncate">New chat</span>
          </Link>
        ) : (
          <Tooltip>
            <TooltipTrigger
              render={
                <Link
                  href={APP_ROUTES.chat}
                  onClick={handleNewChat}
                  aria-label="New chat"
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "icon" }),
                    "size-10 rounded-full",
                    isZeroStateActive
                      ? "bg-gemini-surface-hover text-gemini-text"
                      : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
                  )}
                >
                  <SquarePen className="size-4.5" />
                </Link>
              }
            />
            <TooltipContent side="right" sideOffset={8}>
              New chat
            </TooltipContent>
          </Tooltip>
        )}

        {!expanded ? (
          <SidebarRailButton
            label="Search chats"
            expanded={false}
            onClick={() => {
              dispatch(setSearchOpen(true));
              closeMobileIfNeeded();
            }}
            icon={<Search className="size-4.5 shrink-0" />}
          />
        ) : null}

        {NAV_DESTINATIONS.map(({ segment: itemSegment, href, label, Icon }) => (
          <SidebarRailButton
            key={itemSegment}
            label={label}
            href={href}
            active={segment === itemSegment}
            expanded={expanded}
            onClick={closeMobileIfNeeded}
            icon={<Icon className="size-4.5 shrink-0" />}
          />
        ))}

        {/* More (Gems & Connected Apps) */}
        <DropdownMenu>
          {expanded ? (
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="More"
                  className={cn(
                    "h-9 w-full justify-start gap-3 rounded-full px-3.5 text-[13.5px] font-normal",
                    segment === "gems"
                      ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                      : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
                  )}
                >
                  <MoreHorizontal className="size-4.5 shrink-0" />
                  <span className="truncate">More</span>
                </Button>
              }
            />
          ) : (
            <Tooltip>
              <TooltipTrigger
                render={
                  <DropdownMenuTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label="More"
                        className={cn(
                          "size-10 justify-center rounded-full p-0",
                          segment === "gems"
                            ? "bg-gemini-surface-active text-gemini-surface-active-fg"
                            : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
                        )}
                      >
                        <MoreHorizontal className="size-4.5 shrink-0" />
                      </Button>
                    }
                  />
                }
              />
              <TooltipContent side="right" sideOffset={8}>
                More
              </TooltipContent>
            </Tooltip>
          )}
          <DropdownMenuContent
            side={expanded ? "bottom" : "right"}
            align="start"
            className="w-52 rounded-2xl border border-gemini-border bg-gemini-surface-elevated p-1.5 shadow-xl ring-0"
          >
            <DropdownMenuItem
              render={
                <Link href={APP_ROUTES.gems} onClick={closeMobileIfNeeded} />
              }
              className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
            >
              <GemIcon className="size-4 text-gemini-text-muted" />
              <span>Gems</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                dispatch(setSettingsTab("apps"));
                closeMobileIfNeeded();
              }}
              className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
            >
              <Sparkles className="size-4 text-gemini-text-muted" />
              <span>Connected apps</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <SidebarRailButton
          label="Notebooks"
          href={APP_ROUTES.notebooks}
          active={segment === "notebooks"}
          expanded={expanded}
          onClick={closeMobileIfNeeded}
          icon={<BookMarked className="size-4.5 shrink-0" />}
        />

        {expanded ? <SidebarChatsList isMobile={isMobile} /> : null}
      </div>

      <SidebarFooter expanded={expanded} />
    </div>
  );
});

export function GeminiSidebar() {
  const dispatch = useAppDispatch();
  const isDesktopExpanded = useAppSelector(
    (state) => state.workspaceUi.isDesktopSidebarExpanded,
  );
  const isMobileOpen = useAppSelector(
    (state) => state.workspaceUi.isMobileSidebarOpen,
  );

  return (
    <>
      <aside
        aria-label="Side navigation"
        className={cn(
          "hidden shrink-0 overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none motion-reduce:duration-0 md:block",
          isDesktopExpanded ? "w-72" : "w-13",
        )}
      >
        <SidebarContent expanded={isDesktopExpanded} isMobile={false} />
      </aside>

      <Sheet
        open={isMobileOpen}
        onOpenChange={(open) => {
          if (!open) dispatch(setMobileSidebarOpen(false));
        }}
      >
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-71 max-w-[85vw] border-r border-gemini-border bg-gemini-sidebar p-0 md:hidden"
        >
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          <SidebarContent expanded isMobile />
        </SheetContent>
      </Sheet>
    </>
  );
}
