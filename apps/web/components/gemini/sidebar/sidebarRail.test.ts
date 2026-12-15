import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Search } from "lucide-react";
import { TooltipProvider } from "@repo/ui/tooltip";
import { SidebarFooter } from "./sidebarFooter";
import { SidebarHeader } from "./sidebarHeader";
import { SidebarRailButton } from "./sidebarRailButton";

describe("collapsed sidebar rail", () => {
  test("renders compact header, rail button, and footer sizing in collapsed mode", () => {
    const html = renderToStaticMarkup(
      createElement(TooltipProvider, {
        children: [
          createElement(SidebarHeader, {
            key: "header",
            expanded: false,
            isMobile: false,
            onNewChat: () => {},
            onOpenSearch: () => {},
            onToggleSidebar: () => {},
          }),
          createElement(SidebarRailButton, {
            key: "rail-btn",
            label: "Search chats",
            expanded: false,
            onClick: () => {},
            icon: createElement(Search, { className: "size-4 shrink-0" }),
          }),
          createElement(SidebarFooter, {
            key: "footer",
            expanded: false,
          }),
        ],
      }),
    );

    expect(html).toContain("h-12 justify-center px-1.5");
    expect(html).toContain("size-8 justify-center rounded-xl");
    expect(html).toContain("gap-1 px-1.5 pb-2.5 pt-1.5");
    expect(html).toContain("size-7");
  });
});
