"use client";

import type { ReactNode } from "react";
import {
  BookOpen,
  Check,
  Code2,
  Compass,
  HardDrive,
  Image as ImageIcon,
  Plus,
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
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/tooltip";
import { cn } from "@repo/ui/utils";
import { GEMINI_TOOLS } from "@/lib/gemini/constants";
import type { GeminiToolId } from "@/types/gemini";

export function renderGeminiToolIcon(toolId: GeminiToolId): ReactNode {
  switch (toolId) {
    case "create-images":
      return <ImageIcon className="size-4" />;
    case "deep-research":
      return <Compass className="size-4" />;
    case "canvas":
      return <Code2 className="size-4" />;
    case "guided-learning":
      return <BookOpen className="size-4" />;
    case "create-videos":
      return <Video className="size-4" />;
  }
}

interface UploadToolsMenuProps {
  activeTool: GeminiToolId | null;
  menuPlacement: "up" | "down";
  onTriggerUpload: () => void;
  onDriveHint: () => void;
  onSelectTool: (tool: GeminiToolId | null) => void;
}

export function UploadToolsMenu({
  activeTool,
  menuPlacement,
  onTriggerUpload,
  onDriveHint,
  onSelectTool,
}: UploadToolsMenuProps) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Upload and tools"
                  className={cn(
                    "size-10 shrink-0 rounded-full",
                    activeTool
                      ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)] hover:bg-[var(--gemini-surface-active)]"
                      : "text-[var(--gemini-text-muted)] hover:bg-[var(--gemini-surface-hover)] hover:text-[var(--gemini-text)]",
                  )}
                >
                  <Plus className="size-5" />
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
        className="w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--gemini-border)] bg-[var(--gemini-surface-elevated)] p-1.5 shadow-2xl ring-0"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-[var(--gemini-text-subtle)]">
            Add context
          </DropdownMenuLabel>
          <DropdownMenuItem
            onClick={onTriggerUpload}
            className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-[var(--gemini-text)] focus:bg-[var(--gemini-surface-hover)] focus:text-[var(--gemini-text)]"
          >
            <Upload className="size-4 text-[var(--gemini-text-muted)]" />
            <span>Upload files</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={onDriveHint}
            className="gap-3 rounded-xl px-3 py-2 text-[13.5px] text-[var(--gemini-text)] focus:bg-[var(--gemini-surface-hover)] focus:text-[var(--gemini-text)]"
          >
            <HardDrive className="size-4 text-[var(--gemini-text-muted)]" />
            <span>Add from Drive</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="my-1.5 bg-[var(--gemini-border)]/70" />

        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 py-1 text-[11px] uppercase tracking-wider text-[var(--gemini-text-subtle)]">
            Tools
          </DropdownMenuLabel>
          {GEMINI_TOOLS.map((tool) => {
            const selected = activeTool === tool.id;
            return (
              <DropdownMenuItem
                key={tool.id}
                onClick={() => onSelectTool(selected ? null : tool.id)}
                className={cn(
                  "justify-between gap-3 rounded-xl px-3 py-2",
                  selected
                    ? "bg-[var(--gemini-surface-active)] text-[var(--gemini-surface-active-fg)] focus:bg-[var(--gemini-surface-active)]"
                    : "text-[var(--gemini-text)] focus:bg-[var(--gemini-surface-hover)] focus:text-[var(--gemini-text)]",
                )}
              >
                <span className="flex items-center gap-3">
                  <span className="text-[var(--gemini-text-muted)]">
                    {renderGeminiToolIcon(tool.id)}
                  </span>
                  <span>
                    <span className="block text-[13.5px] font-medium">
                      {tool.label}
                    </span>
                    <span className="block text-[11px] text-[var(--gemini-text-subtle)]">
                      {tool.description}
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
}
