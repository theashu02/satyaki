"use client";

import { memo } from "react";
import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import {
  Clock,
  GraduationCap,
  ImagePlus,
  LayoutGrid,
  Search,
  SquarePen,
} from "lucide-react";
import { buttonVariants } from "@repo/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES } from "@/common/config/routes";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  setMobileSidebarOpen,
  setSearchOpen,
  setSettingsTab,
  toggleDesktopSidebar,
} from "@/store/slices/workspaceUiSlice";
import { startNewChatThunk } from "@/store/thunks";
import { SidebarChatsList } from "./sidebar/sidebarChatsList";
import { SidebarFooter } from "./sidebar/sidebarFooter";
import { SidebarHeader } from "./sidebar/sidebarHeader";
import { SidebarMoreSection } from "./sidebar/sidebarMoreSection";
import { SidebarRailButton } from "./sidebar/sidebarRailButton";

const NAV_DESTINATIONS: ReadonlyArray<{
  segment: string;
  href: string;
  label: string;
  Icon: typeof LayoutGrid;
}> = [
  {
    segment: "library",
    href: APP_ROUTES.library,
    label: "Library",
    Icon: LayoutGrid,
  },
  {
    segment: "image",
    href: APP_ROUTES.image,
    label: "Images",
    Icon: ImagePlus,
  },
  {
    segment: "scheduled",
    href: APP_ROUTES.scheduled,
    label: "Scheduled",
    Icon: Clock,
  },
  {
    segment: "students",
    href: APP_ROUTES.students,
    label: "Students",
    Icon: GraduationCap,
  },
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
    <div
      className={cn(
        "flex h-full flex-col text-gemini-text select-none transition-colors duration-300 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none",
        expanded ? "bg-gemini-sidebar" : "bg-transparent",
      )}
    >
      <SidebarHeader
        expanded={expanded}
        isMobile={isMobile}
        onNewChat={handleNewChat}
        onOpenSearch={() => {
          dispatch(setSearchOpen(true));
          closeMobileIfNeeded();
        }}
        onToggleSidebar={
          isMobile
            ? () => dispatch(setMobileSidebarOpen(false))
            : () => dispatch(toggleDesktopSidebar())
        }
      />

      {/* Scrollable Rail Actions & Chats */}
      <div
        className={cn(
          "no-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-2",
          expanded ? "px-2.5" : "flex flex-col items-center gap-1 px-1.5 pt-1",
        )}
      >
        {expanded ? (
          <Link
            href={APP_ROUTES.chat}
            onClick={handleNewChat}
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "mb-1 h-10 w-full justify-start gap-3 rounded-full px-3 text-[13.5px] font-medium",
              isZeroStateActive
                ? "bg-gemini-bg/75 text-gemini-text dark:bg-gemini-bg/85"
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
                    "size-9.5 rounded-full",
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

        {expanded ? (
          <>
            <SidebarMoreSection
              segment={segment}
              onNavigate={closeMobileIfNeeded}
              onOpenConnectedApps={() => {
                dispatch(setSettingsTab("apps"));
                closeMobileIfNeeded();
              }}
            />
            <SidebarChatsList isMobile={isMobile} />
          </>
        ) : null}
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
          className="w-[min(84vw,320px)] border-r-0 bg-gemini-sidebar p-0 md:hidden"
        >
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          <SidebarContent expanded isMobile />
        </SheetContent>
      </Sheet>
    </>
  );
}
