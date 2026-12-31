"use client";

import { memo, useState, type ReactNode } from "react";
import {
  BookOpen,
  Check,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { UPLOAD_TOOLS_STYLES as s } from "@/css/composer.styles";
import { SATYAKI_TOOLS, type SatyakiToolId } from "@/lib/tools";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";

const TOOL_ICONS: Record<SatyakiToolId, LucideIcon> = {
  "create-images": ImageIcon,
  "web-search": Globe,
  "research-paper": GraduationCap,
  "developer-search": Terminal,
  "canvas": Code2,
  "guided-learning": BookOpen,
  "create-videos": Video,
};

export function renderSatyakiToolIcon(toolId: SatyakiToolId): ReactNode {
  const Icon = TOOL_ICONS[toolId];
  return <Icon className={s.icon} strokeWidth={2} />;
}

interface UploadToolsMenuProps {
  menuPlacement: "up" | "down";
  onTriggerUpload: () => void;
  onAfterSelectTool?: () => void;
}

export const UploadToolsMenu = memo(function UploadToolsMenu({
  menuPlacement,
  onTriggerUpload,
  onAfterSelectTool,
}: UploadToolsMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const activeTool = useWorkspaceStore((state) => state.activeTool);
  const setActiveTool = useWorkspaceStore((state) => state.setActiveTool);

  const handleSelectTool = (toolId: SatyakiToolId, selected: boolean) => {
    setActiveTool(selected ? null : toolId);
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
                  className={cn(s.trigger, activeTool ? s.triggerActive : s.triggerIdle)}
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

      <DropdownMenuContent
        side={menuPlacement === "up" ? "top" : "bottom"}
        align="start"
        sideOffset={8}
        className={s.menuSurface}
      >
        <DropdownMenuItem onClick={onTriggerUpload} className={s.item}>
          <Upload className={s.icon} strokeWidth={2} />
          <span className={s.label}>Upload files</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator className={s.separator} />

        {SATYAKI_TOOLS.map((tool) => {
          const selected = activeTool === tool.id;
          return (
            <DropdownMenuItem
              key={tool.id}
              onClick={() => handleSelectTool(tool.id, selected)}
              className={s.item}
            >
              {renderSatyakiToolIcon(tool.id)}
              <span className={s.label}>{tool.label}</span>
              {selected ? <Check className={s.checkTrail} strokeWidth={1.75} /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
});
