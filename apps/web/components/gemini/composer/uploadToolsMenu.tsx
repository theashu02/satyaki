"use client";

import { memo, useState, type ReactNode } from "react";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import {
  BookOpen,
  Code2,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Plus,
  Terminal,
  Upload,
  Video,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import { DropdownMenu, DropdownMenuGroup, DropdownMenuTrigger } from "@repo/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { APP_ROUTES, GEMINI_TOOLS, type GeminiToolId } from "@/common";
import { setActiveTool } from "@/store";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { UPLOAD_TOOLS_STYLES as s } from "@/css/composer.styles";
import { PickerMenuContent, PickerOptionItem } from "./pickerOptionItem";

const ICON_STROKE_WIDTH = 2;

const TOOL_ICONS: Record<GeminiToolId, LucideIcon> = {
  "create-images": ImageIcon,
  "web-search": Globe,
  "research-paper": GraduationCap,
  "developer-search": Terminal,
  canvas: Code2,
  "guided-learning": BookOpen,
  "create-videos": Video,
};

export function renderGeminiToolIcon(toolId: GeminiToolId): ReactNode {
  const Icon = TOOL_ICONS[toolId];
  return <Icon className={s.icon} strokeWidth={ICON_STROKE_WIDTH} />;
}

interface UploadToolsMenuProps {
  menuPlacement: "up" | "down";
  imageMode?: boolean;
  connectorsActive?: boolean;
  onTriggerUpload: () => void;
  onAfterSelectTool?: () => void;
}

export const UploadToolsMenu = memo(function UploadToolsMenu({
  menuPlacement,
  imageMode,
  connectorsActive = false,
  onTriggerUpload,
  onAfterSelectTool,
}: UploadToolsMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dispatch = useAppDispatch();
  const router = useRouter();
  const segment = useSelectedLayoutSegment();
  const activeTool = useAppSelector((state) => state.composer.activeTool);
  const activeConversationId = useAppSelector((state) => state.workspaceUi.activeConversationId);
  const isTemporaryMode = useAppSelector((state) => state.workspaceUi.isTemporaryMode);
  const effectiveActiveTool = imageMode ? "create-images" : activeTool;

  const handleSelectTool = (toolId: GeminiToolId, selected: boolean) => {
    if (selected) {
      dispatch(setActiveTool(null));
      if (segment === "image") router.push(APP_ROUTES.chat);
    } else {
      dispatch(setActiveTool(toolId));
      if (
        toolId === "create-images" &&
        segment === null &&
        activeConversationId === null &&
        !isTemporaryMode
      ) {
        router.push(APP_ROUTES.image);
      } else if (toolId !== "create-images" && segment === "image") {
        router.push(APP_ROUTES.chat);
      }
    }
    onAfterSelectTool?.();
  };

  return (
    <DropdownMenu modal={false} open={menuOpen} onOpenChange={setMenuOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    s.trigger,
                    !imageMode && effectiveActiveTool ? s.triggerActive : s.triggerIdle,
                  )}
                >
                  <Plus className={cn(s.plusIcon, menuOpen && s.plusOpen)} />
                </Button>
              }
            />
          }
        />
        <TooltipContent side={menuPlacement === "up" ? "top" : "bottom"}>
          Upload and tools
        </TooltipContent>
      </Tooltip>

      <PickerMenuContent menuPlacement={menuPlacement} align="start">
        <DropdownMenuGroup>
          <PickerOptionItem
            label="Upload files"
            icon={<Upload className={s.icon} strokeWidth={2} />}
            onSelect={onTriggerUpload}
          />
        </DropdownMenuGroup>

        <DropdownMenuGroup>
          {GEMINI_TOOLS.map((tool) => {
            const isBlockedByConnectors = tool.id === "web-search" && connectorsActive;
            const selected = !isBlockedByConnectors && effectiveActiveTool === tool.id;
            return (
              <PickerOptionItem
                key={tool.id}
                label={tool.label}
                meta={
                  isBlockedByConnectors ? "Disabled while MCP connectors are active" : undefined
                }
                icon={renderGeminiToolIcon(tool.id)}
                selected={selected}
                disabled={isBlockedByConnectors}
                onSelect={() => handleSelectTool(tool.id, selected)}
              />
            );
          })}
        </DropdownMenuGroup>
      </PickerMenuContent>
    </DropdownMenu>
  );
});
