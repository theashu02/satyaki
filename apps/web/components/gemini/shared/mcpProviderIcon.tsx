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
  type LucideIcon,
} from "lucide-react";
import { cn } from "@repo/ui/utils";
import type { McpProviderId } from "@satyaki/types";
import { MCP_PROVIDER_ICON_STYLES } from "@/css/shared.styles";

const PROVIDER_ICONS: Record<McpProviderId, LucideIcon> = {
  database: Database,
  notion: FileText,
  linear: Layers,
  slack: Hash,
  figma: PenTool,
  github: GitBranch,
  firecrawl: Flame,
  himalayas: Mountain,
  ashby: Users,
  vercel: Triangle,
  custom: Plug,
};

export function renderProviderIcon(
  providerId: McpProviderId,
  className: string = MCP_PROVIDER_ICON_STYLES.iconSm,
) {
  const Icon = PROVIDER_ICONS[providerId];
  return (
    <Icon
      className={cn(
        className,
        providerId === "vercel" && MCP_PROVIDER_ICON_STYLES.vercelFill,
      )}
    />
  );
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
  const isSmall = size === "sm";
  return (
    <span
      className={cn(
        MCP_PROVIDER_ICON_STYLES.tile,
        isSmall ? MCP_PROVIDER_ICON_STYLES.tileSm : MCP_PROVIDER_ICON_STYLES.tileMd,
        MCP_PROVIDER_ICON_STYLES.tones[providerId],
        className,
      )}
    >
      {renderProviderIcon(
        providerId,
        isSmall ? MCP_PROVIDER_ICON_STYLES.iconSm : MCP_PROVIDER_ICON_STYLES.iconMd,
      )}
      {statusDotClass ? (
        <span
          className={cn(MCP_PROVIDER_ICON_STYLES.statusDot, statusDotClass)}
        />
      ) : null}
    </span>
  );
}
