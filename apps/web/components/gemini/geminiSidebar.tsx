"use client";

import { memo } from "react";
import { usePathname, useRouter } from "next/navigation";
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
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  enterCreateImageModeThunk,
  startNewChatThunk,
} from "@/store/workspaceThunks";
import {
  setActiveView,
  setMobileSidebarOpen,
  setSearchOpen,
  setSettingsTab,
  toggleDesktopSidebar,
} from "@/store/workspaceUiSlice";
import type { GeminiViewMode } from "@/types/gemini";
import { GeminiSparkleIcon, GemIcon } from "./geminiIcons";
import { TooltipIconButton } from "./shared/tooltipIconButton";
import { SidebarChatsList } from "./sidebar/sidebarChatsList";
import { SidebarFooter } from "./sidebar/sidebarFooter";
import { SidebarRailButton } from "./sidebar/sidebarRailButton";

const NAV_DESTINATIONS: Array<{
  id: Exclude<GeminiViewMode, "chat" | "gems" | "notebooks">;
  label: string;
  Icon: typeof LayoutGrid;
}> = [
  { id: "library", label: "Library", Icon: LayoutGrid },
  { id: "images", label: "Images", Icon: ImagePlus },
  { id: "scheduled", label: "Scheduled", Icon: Clock },
  { id: "students", label: "Students", Icon: GraduationCap },
];

const SidebarContent = memo(function SidebarContent({
  expanded,
  isMobile,
}: {
  expanded: boolean;
  isMobile: boolean;
}) {
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const router = useRouter();
  const isImageRoute = pathname === "/image";
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const activeView = useAppSelector((state) => state.workspaceUi.activeView);

  const isZeroStateActive =
    !isImageRoute && activeView === "chat" && activeConversationId === null;

  const closeMobileIfNeeded = () => {
    if (isMobile) {
      dispatch(setMobileSidebarOpen(false));
    }
  };

  const handleNewChat = () => {
    dispatch(startNewChatThunk());
    if (pathname !== "/") {
      router.push("/");
    }
    closeMobileIfNeeded();
  };

  const handleSelectView = (view: GeminiViewMode) => {
    if (view === "images") {
      dispatch(enterCreateImageModeThunk());
      if (!isImageRoute) {
        router.push("/image");
      }
      closeMobileIfNeeded();
      return;
    }
    dispatch(setActiveView(view));
    if (pathname !== "/") {
      router.push("/");
    }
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
            <Button
              type="button"
              variant="ghost"
              onClick={handleNewChat}
              aria-label="Satyaki – new chat"
              className="h-auto gap-2.5 rounded-full px-2 py-1.5 font-normal hover:bg-gemini-surface-hover"
            >
              <GeminiSparkleIcon className="size-6" />
              <span className="text-[19px] font-medium tracking-[-0.02em] text-gemini-text">
                Satyaki
              </span>
            </Button>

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
          <Button
            type="button"
            variant="ghost"
            onClick={handleNewChat}
            className={cn(
              "mb-1 h-10 w-full justify-start gap-3 rounded-full px-3.5 text-[13.5px] font-medium",
              isZeroStateActive
                ? "bg-gemini-surface-hover text-gemini-text"
                : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
            )}
          >
            <SquarePen className="size-4.5 shrink-0" />
            <span className="truncate">New chat</span>
          </Button>
        ) : (
          <TooltipIconButton
            tooltip="New chat"
            tooltipSide="right"
            tooltipSideOffset={8}
            size="icon"
            onClick={handleNewChat}
            aria-label="New chat"
            className={cn(
              "size-10 rounded-full",
              isZeroStateActive
                ? "bg-gemini-surface-hover text-gemini-text"
                : "text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text",
            )}
          >
            <SquarePen className="size-4.5" />
          </TooltipIconButton>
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

        {NAV_DESTINATIONS.map(({ id, label, Icon }) => (
          <SidebarRailButton
            key={id}
            label={label}
            active={
              id === "images"
                ? isImageRoute
                : !isImageRoute && activeView === id
            }
            expanded={expanded}
            onClick={() => handleSelectView(id)}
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
                    activeView === "gems" && !isImageRoute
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
                          activeView === "gems" && !isImageRoute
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
              onClick={() => handleSelectView("gems")}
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
          active={activeView === "notebooks" && !isImageRoute}
          expanded={expanded}
          onClick={() => handleSelectView("notebooks")}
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
