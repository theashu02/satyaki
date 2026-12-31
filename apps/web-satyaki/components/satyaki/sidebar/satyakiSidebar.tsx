"use client";

import { memo, useCallback } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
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
import { SATYAKI_SIDEBAR_STYLES } from "@/css/sidebar.styles";
import { useActiveConversationId } from "@/hooks/useActiveConversationId";
import { APP_ROUTES } from "@/lib/routes";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { SidebarChatsList } from "./sidebarChatsList";
import { SidebarFooter } from "./sidebarFooter";
import { SidebarHeader } from "./sidebarHeader";
import { SidebarMoreSection } from "./sidebarMoreSection";
import { SidebarRailButton } from "./sidebarRailButton";

const NAV_DESTINATIONS = [
  { segment: "library", href: APP_ROUTES.library, label: "Library", Icon: LayoutGrid },
  { segment: "image", href: APP_ROUTES.image, label: "Images", Icon: ImagePlus },
  { segment: "scheduled", href: APP_ROUTES.scheduled, label: "Scheduled", Icon: Clock },
  { segment: "students", href: APP_ROUTES.students, label: "Students", Icon: GraduationCap },
  { segment: "plugins", href: APP_ROUTES.plugins, label: "Plugins", Icon: Plug },
] as const;

const SidebarContent = memo(function SidebarContent({
  expanded,
  isMobile,
}: {
  expanded: boolean;
  isMobile: boolean;
}) {
  const segment = useSelectedLayoutSegment();
  const activeConversationId = useActiveConversationId();
  const isZeroStateActive = segment === null && activeConversationId === null;

  const setSearchOpen = useWorkspaceStore((state) => state.setSearchOpen);
  const setMobileSidebarOpen = useWorkspaceStore((state) => state.setMobileSidebarOpen);
  const toggleDesktopSidebar = useWorkspaceStore((state) => state.toggleDesktopSidebar);

  const closeMobileIfNeeded = useCallback(() => {
    if (isMobile) setMobileSidebarOpen(false);
  }, [isMobile, setMobileSidebarOpen]);

  const handleOpenSearch = useCallback(() => {
    setSearchOpen(true);
    closeMobileIfNeeded();
  }, [closeMobileIfNeeded, setSearchOpen]);

  const handleToggleSidebar = useCallback(() => {
    if (isMobile) {
      setMobileSidebarOpen(false);
    } else {
      toggleDesktopSidebar();
    }
  }, [isMobile, setMobileSidebarOpen, toggleDesktopSidebar]);

  return (
    <div
      className={cn(
        SATYAKI_SIDEBAR_STYLES.root,
        expanded ? SATYAKI_SIDEBAR_STYLES.rootExpanded : SATYAKI_SIDEBAR_STYLES.rootCollapsed,
      )}
    >
      <SidebarHeader
        expanded={expanded}
        isMobile={isMobile}
        onNewChat={closeMobileIfNeeded}
        onOpenSearch={handleOpenSearch}
        onToggleSidebar={handleToggleSidebar}
      />

      <div
        className={cn(
          SATYAKI_SIDEBAR_STYLES.scrollArea,
          expanded
            ? SATYAKI_SIDEBAR_STYLES.scrollAreaExpanded
            : SATYAKI_SIDEBAR_STYLES.scrollAreaCollapsed,
        )}
      >
        <SidebarRailButton
          label="New chat"
          href={APP_ROUTES.chat}
          active={isZeroStateActive}
          expanded={expanded}
          onClick={closeMobileIfNeeded}
          icon={<SquarePen className={SATYAKI_SIDEBAR_STYLES.railIcon} strokeWidth={2.5} />}
          className={expanded ? SATYAKI_SIDEBAR_STYLES.newChatExpanded : undefined}
        />

        {!expanded ? (
          <SidebarRailButton
            label="Search chats"
            expanded={false}
            onClick={handleOpenSearch}
            icon={<Search className={SATYAKI_SIDEBAR_STYLES.railIcon} strokeWidth={2.5} />}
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
            icon={<Icon className={SATYAKI_SIDEBAR_STYLES.railIcon} strokeWidth={2.5} />}
          />
        ))}

        <SidebarRailButton
          label="Knowledge Base"
          href={APP_ROUTES.knowledgeBaseCreate}
          active={segment === "knowledge-base"}
          expanded={expanded}
          onClick={closeMobileIfNeeded}
          icon={<Notebook className={SATYAKI_SIDEBAR_STYLES.railIcon} strokeWidth={2.5} />}
        />

        {expanded ? (
          <>
            <SidebarMoreSection segment={segment} onNavigate={closeMobileIfNeeded} />
            <SidebarChatsList isMobile={isMobile} />
          </>
        ) : null}
      </div>

      <SidebarFooter expanded={expanded} />
    </div>
  );
});

export function SatyakiSidebar({
  overlayWhenCollapsed = false,
}: {
  overlayWhenCollapsed?: boolean;
}) {
  const isDesktopExpanded = useWorkspaceStore((state) => state.isDesktopSidebarExpanded);
  const isMobileOpen = useWorkspaceStore((state) => state.isMobileSidebarOpen);
  const setMobileSidebarOpen = useWorkspaceStore((state) => state.setMobileSidebarOpen);

  return (
    <>
      <aside
        className={cn(
          SATYAKI_SIDEBAR_STYLES.aside,
          isDesktopExpanded
            ? SATYAKI_SIDEBAR_STYLES.asideExpanded
            : overlayWhenCollapsed
              ? SATYAKI_SIDEBAR_STYLES.asideCollapsedOverlay
              : SATYAKI_SIDEBAR_STYLES.asideCollapsed,
        )}
      >
        <SidebarContent expanded={isDesktopExpanded} isMobile={false} />
      </aside>

      <Sheet
        open={isMobileOpen}
        onOpenChange={(open) => {
          if (!open) setMobileSidebarOpen(false);
        }}
      >
        <SheetContent
          side="left"
          showCloseButton={false}
          className={SATYAKI_SIDEBAR_STYLES.sheetContent}
        >
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          <SidebarContent expanded isMobile />
        </SheetContent>
      </Sheet>
    </>
  );
}
