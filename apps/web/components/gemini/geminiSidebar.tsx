"use client";

import { memo, useCallback } from "react";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import {
  Clock,
  GraduationCap,
  ImagePlus,
  LayoutGrid,
  Notebook,
  Plug,
  Search,
  SquarePen,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/sheet";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES } from "@/common";
import {
  setMobileSidebarOpen,
  setSearchOpen,
  startNewChatThunk,
  toggleDesktopSidebar,
} from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { readKnowledgeBases } from "./knowledge-base/storage";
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
  {
    segment: "plugins",
    href: APP_ROUTES.plugins,
    label: "Plugins",
    Icon: Plug,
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
  const router = useRouter();
  const segment = useSelectedLayoutSegment();
  const isZeroStateActive = useAppSelector(
    (state) =>
      segment === null && state.workspaceUi.activeConversationId === null,
  );
  const iconClass = expanded ? "size-4.5 shrink-0" : "size-4.5 shrink-0";

  const closeMobileIfNeeded = useCallback(() => {
    if (isMobile) {
      dispatch(setMobileSidebarOpen(false));
    }
  }, [dispatch, isMobile]);

  const handleNewChat = useCallback(() => {
    dispatch(startNewChatThunk());
    closeMobileIfNeeded();
  }, [closeMobileIfNeeded, dispatch]);

  const handleOpenSearch = useCallback(() => {
    dispatch(setSearchOpen(true));
    closeMobileIfNeeded();
  }, [closeMobileIfNeeded, dispatch]);

  const handleToggleSidebar = useCallback(() => {
    if (isMobile) {
      dispatch(setMobileSidebarOpen(false));
    } else {
      dispatch(toggleDesktopSidebar());
    }
  }, [dispatch, isMobile]);

  const handleOpenKnowledgeBase = useCallback(() => {
    const target =
      readKnowledgeBases().length > 0
        ? APP_ROUTES.knowledgeBase
        : APP_ROUTES.knowledgeBaseCreate;
    router.push(target);
    closeMobileIfNeeded();
  }, [closeMobileIfNeeded, router]);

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
        onOpenSearch={handleOpenSearch}
        onToggleSidebar={handleToggleSidebar}
      />

      {/* Scrollable Rail Actions & Chats */}
      <div
        className={cn(
          "no-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-2",
          expanded ? "px-2.5" : "flex flex-col items-center gap-0.5 px-1.5 pt-0.5",
        )}
      >
        <SidebarRailButton
          label="New chat"
          href={APP_ROUTES.chat}
          active={isZeroStateActive}
          expanded={expanded}
          onClick={handleNewChat}
          icon={<SquarePen className={iconClass} strokeWidth={2.5} />}
          className={expanded ? "mb-1 h-10 px-3 font-medium" : undefined}
        />

        {!expanded ? (
          <SidebarRailButton
            label="Search chats"
            expanded={false}
            onClick={handleOpenSearch}
            icon={<Search className={iconClass} strokeWidth={2.5} />}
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
            icon={<Icon className={iconClass} strokeWidth={2.5} />}
          />
        ))}

        <SidebarRailButton
          label="Knowledge Base"
          active={segment === "knowledge-base"}
          expanded={expanded}
          onClick={handleOpenKnowledgeBase}
          icon={<Notebook className={iconClass} strokeWidth={2.5} />}
        />

        {expanded ? (
          <>
            <SidebarMoreSection
              segment={segment}
              onNavigate={closeMobileIfNeeded}
            />
            <SidebarChatsList isMobile={isMobile} />
          </>
        ) : null}
      </div>

      <SidebarFooter expanded={expanded} />
    </div>
  );
});

export function GeminiSidebar({
  overlayWhenCollapsed = false,
}: {
  overlayWhenCollapsed?: boolean;
}) {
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
          isDesktopExpanded
            ? "w-72"
            : overlayWhenCollapsed
              ? "w-13 md:fixed md:inset-y-0 md:left-0 md:z-30"
              : "w-12",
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
