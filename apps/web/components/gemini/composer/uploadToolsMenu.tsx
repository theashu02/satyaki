"use client";

import { memo, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import {
  BookOpen,
  Check,
  Code2,
  Compass,
  GraduationCap,
  Image as ImageIcon,
  Plug,
  Plus,
  Terminal,
  Upload,
  Video,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES, GEMINI_TOOLS, type GeminiToolId } from "@/common";
import { setActiveTool } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const DynamicConnectorsSubmenuContent = dynamic(
  () =>
    import("./connectorsSubmenuContent").then(
      (mod) => mod.ConnectorsSubmenuContent,
    ),
  { ssr: false },
);

export function renderGeminiToolIcon(toolId: GeminiToolId): ReactNode {
  switch (toolId) {
    case "create-images":
      return <ImageIcon className="size-4" />;
    case "web-search":
      return <Compass className="size-4" />;
    case "research-paper":
      return <GraduationCap className="size-4" />;
    case "developer-search":
      return <Terminal className="size-4" />;
    case "canvas":
      return <Code2 className="size-4" />;
    case "guided-learning":
      return <BookOpen className="size-4" />;
    case "create-videos":
      return <Video className="size-4" />;
  }
}

interface UploadToolsMenuProps {
  menuPlacement: "up" | "down";
  imageMode?: boolean;
  connectorsActive?: boolean;
  activeConnectorCount?: number;
  onTriggerUpload: () => void;
  onAfterSelectTool?: () => void;
}

export const UploadToolsMenu = memo(function UploadToolsMenu({
  menuPlacement,
  imageMode,
  connectorsActive = false,
  activeConnectorCount = 0,
  onTriggerUpload,
  onAfterSelectTool,
}: UploadToolsMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dispatch = useAppDispatch();
  const router = useRouter();
  const segment = useSelectedLayoutSegment();
  const activeTool = useAppSelector((state) => state.composer.activeTool);
  const activeConversationId = useAppSelector(
    (state) => state.workspaceUi.activeConversationId,
  );
  const isTemporaryMode = useAppSelector(
    (state) => state.workspaceUi.isTemporaryMode,
  );
  const effectiveActiveTool = imageMode ? "create-images" : activeTool;

  const handleSelectTool = (toolId: GeminiToolId, selected: boolean) => {
    if (toolId === "create-images") {
      if (selected) {
        dispatch(setActiveTool(null));
        if (segment === "image") {
          router.push(APP_ROUTES.chat);
        }
      } else {
        dispatch(setActiveTool("create-images"));
        if (
          segment === null &&
          activeConversationId === null &&
          !isTemporaryMode
        ) {
          router.push(APP_ROUTES.image);
        }
      }
      onAfterSelectTool?.();
      return;
    }

    dispatch(setActiveTool(selected ? null : toolId));
    if (segment === "image") {
      router.push(APP_ROUTES.chat);
    }
    onAfterSelectTool?.();
  };

  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "size-9 shrink-0 rounded-full",
                    !imageMode && (effectiveActiveTool || activeConnectorCount > 0)
                      ? "bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active"
                      : "text-gemini-text-muted hover:bg-black/8 hover:text-gemini-text dark:hover:bg-white/10",
                  )}
                >
                  <Plus
                    className={cn(
                      "size-5.5 transition-transform duration-200",
                      menuOpen && "rotate-45",
                    )}
                  />
                </Button>
              }
            />
          }
        />
        <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
          Upload and tools
        </TooltipContent>
      </Tooltip>

      <DropdownMenuContent
        side={menuPlacement === "up" ? "top" : "bottom"}
        align="start"
        sideOffset={8}
        className="no-scrollbar w-64 max-w-[calc(100vw-2rem)] rounded-3xl border border-gemini-border/80 bg-gemini-surface-elevated/95 p-2 shadow-[0_20px_50px_-14px_rgba(0,0,0,0.45)] backdrop-blur-xl ring-1 ring-foreground/4"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
            Add context
          </DropdownMenuLabel>
          <DropdownMenuItem
            onClick={onTriggerUpload}
            className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text"
          >
            <Upload className="size-4 text-gemini-text-muted" />
            <span>Upload files</span>
          </DropdownMenuItem>
          {!imageMode ? (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text data-popup-open:bg-gemini-surface-hover">
                <Plug className="size-4 text-gemini-text-muted" />
                <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                  <span>Connectors</span>
                  {activeConnectorCount > 0 ? (
                    <span className="rounded-full bg-gemini-accent/15 px-2 py-0.5 text-[11px] font-medium text-gemini-accent">
                      {activeConnectorCount} active
                    </span>
                  ) : null}
                </span>
              </DropdownMenuSubTrigger>
              {menuOpen ? <DynamicConnectorsSubmenuContent /> : null}
            </DropdownMenuSub>
          ) : null}
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="my-1.5 bg-gemini-border/70" />

        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-gemini-text-subtle">
            Tools
          </DropdownMenuLabel>
          {GEMINI_TOOLS.map((tool) => {
            const isBlockedByConnectors =
              tool.id === "web-search" && connectorsActive;
            const selected =
              !isBlockedByConnectors && effectiveActiveTool === tool.id;
            return (
              <DropdownMenuItem
                key={tool.id}
                disabled={isBlockedByConnectors}
                onClick={() => {
                  if (isBlockedByConnectors) return;
                  handleSelectTool(tool.id, selected);
                }}
                className={cn(
                  "justify-between gap-3 rounded-xl px-3 py-2",
                  selected
                    ? "bg-gemini-surface-active text-gemini-surface-active-fg focus:bg-gemini-surface-active"
                    : "text-gemini-text focus:bg-gemini-surface-hover focus:text-gemini-text",
                )}
              >
                <span className="flex items-center gap-3">
                  <span className="text-gemini-text-muted">
                    {renderGeminiToolIcon(tool.id)}
                  </span>
                  <span>
                    <span className="block text-[13.5px] font-medium">
                      {tool.label}
                    </span>
                    <span className="block text-[11px] text-gemini-text-subtle">
                      {isBlockedByConnectors
                        ? "Disabled while MCP connectors are active"
                        : tool.description}
                    </span>
                  </span>
                </span>
                {selected ? <Check className="size-4 shrink-0" /> : null}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
});
