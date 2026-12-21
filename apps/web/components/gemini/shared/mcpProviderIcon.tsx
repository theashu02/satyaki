import {
  Database,
  FileText,
  Flame,
  GitBranch,
  Hash,
  Layers,
  Mountain,
  PenTool,
  Plug,
  Triangle,
  Users,
} from "lucide-react";
import { cn } from "@repo/ui/utils";
import type { McpProviderId } from "@satyaki/types";

const PROVIDER_TILE_TONES: Record<McpProviderId, string> = {
  database:
    "bg-gemini-brand-blue/16 text-gemini-brand-blue ring-1 ring-gemini-brand-blue/25",
  notion:
    "bg-gemini-surface text-gemini-text ring-1 ring-gemini-border",
  linear:
    "bg-gemini-brand-purple/16 text-gemini-brand-purple ring-1 ring-gemini-brand-purple/25",
  slack:
    "bg-gemini-brand-rose/16 text-gemini-brand-rose ring-1 ring-gemini-brand-rose/25",
  figma:
    "bg-gemini-brand-cyan/16 text-gemini-brand-cyan ring-1 ring-gemini-brand-cyan/25",
  github:
    "bg-gemini-surface text-gemini-text ring-1 ring-gemini-border",
  firecrawl:
    "bg-gemini-brand-yellow/16 text-gemini-brand-yellow ring-1 ring-gemini-brand-yellow/25",
  himalayas:
    "bg-gemini-brand-blue/16 text-gemini-brand-blue ring-1 ring-gemini-brand-blue/25",
  ashby:
    "bg-gemini-brand-purple/16 text-gemini-brand-purple ring-1 ring-gemini-brand-purple/25",
  vercel:
    "bg-gemini-surface text-gemini-text ring-1 ring-gemini-border",
  custom:
    "bg-gemini-brand-green/16 text-gemini-brand-green ring-1 ring-gemini-brand-green/25",
};

export function renderProviderIcon(
  providerId: McpProviderId,
  className = "size-4",
) {
  switch (providerId) {
    case "database":
      return <Database className={className} />;
    case "notion":
      return <FileText className={className} />;
    case "linear":
      return <Layers className={className} />;
    case "slack":
      return <Hash className={className} />;
    case "figma":
      return <PenTool className={className} />;
    case "github":
      return <GitBranch className={className} />;
    case "firecrawl":
      return <Flame className={className} />;
    case "himalayas":
      return <Mountain className={className} />;
    case "ashby":
      return <Users className={className} />;
    case "vercel":
      return <Triangle className={cn(className, "fill-current")} />;
    case "custom":
      return <Plug className={className} />;
  }
}

interface McpProviderTileProps {
  providerId: McpProviderId;
  statusDotClass?: string;
  size?: "sm" | "md";
  className?: string;
}

export function McpProviderTile({
  providerId,
  statusDotClass,
  size = "md",
  className,
}: McpProviderTileProps) {
  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-xl",
        size === "sm" ? "size-8" : "size-10",
        PROVIDER_TILE_TONES[providerId],
        className,
      )}
    >
      {renderProviderIcon(providerId, size === "sm" ? "size-4" : "size-4.5")}
      {statusDotClass ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-gemini-surface-elevated",
            statusDotClass,
          )}
        />
      ) : null}
    </span>
  );
}
