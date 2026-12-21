"use client";

import { memo } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { buttonVariants } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type { McpConnectorCatalogItem, McpProviderId } from "@satyaki/types";
import { renderProviderIcon } from "../../shared/mcpProviderIcon";
import { ConnectPluginControl } from "./connectPluginButton";

const SQUIRCLE_ICON_TONES: Record<McpProviderId, string> = {
  database:
    "bg-gemini-brand-blue/14 text-gemini-brand-blue border-gemini-brand-blue/20",
  notion: "bg-gemini-surface-elevated text-gemini-text border-gemini-border",
  linear:
    "bg-gemini-brand-purple/14 text-gemini-brand-purple border-gemini-brand-purple/20",
  slack:
    "bg-gemini-brand-rose/14 text-gemini-brand-rose border-gemini-brand-rose/20",
  figma:
    "bg-gemini-brand-cyan/14 text-gemini-brand-cyan border-gemini-brand-cyan/20",
  github: "bg-gemini-surface-elevated text-gemini-text border-gemini-border",
  firecrawl:
    "bg-gemini-brand-yellow/14 text-gemini-brand-yellow border-gemini-brand-yellow/25",
  himalayas:
    "bg-gemini-brand-blue/14 text-gemini-brand-blue border-gemini-brand-blue/20",
  ashby:
    "bg-gemini-brand-purple/14 text-gemini-brand-purple border-gemini-brand-purple/20",
  vercel: "bg-gemini-surface-elevated text-gemini-text border-gemini-border",
  custom:
    "bg-gemini-brand-green/14 text-gemini-brand-green border-gemini-brand-green/20",
};

export function PluginSquircleIcon({
  providerId,
  size = "md",
  statusDotClass,
  className,
}: {
  providerId: McpProviderId;
  size?: "sm" | "md" | "lg";
  statusDotClass?: string;
  className?: string;
}) {
  const sizeClass =
    size === "lg"
      ? "size-14 rounded-xl"
      : size === "sm"
        ? "size-8 rounded-md"
        : "size-9 rounded-[8px]";
  const iconClass =
    size === "lg" ? "size-7" : size === "sm" ? "size-4" : "size-4.5";

  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center border",
        sizeClass,
        SQUIRCLE_ICON_TONES[providerId],
        className,
      )}
    >
      {renderProviderIcon(providerId, iconClass)}
      {statusDotClass ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-gemini-bg",
            statusDotClass,
          )}
        />
      ) : null}
    </span>
  );
}

interface PluginRowCardProps {
  providerId: McpProviderId;
  catalogItem?: McpConnectorCatalogItem;
  title: string;
  subtitle: string;
  detailHref?: string;
  onOpenDetail?: () => void;
  connected?: boolean;
  isOAuthBusy?: boolean;
  statusDotClass?: string;
  onConnectOAuth?: () => void;
  onConnectSecretKey?: () => void;
}

/**
 * Two-column plugin row card:
 * 36px bordered squircle icon, title (16px/500), 1-line subtitle (14px), and right action.
 */
export const PluginRowCard = memo(function PluginRowCard({
  providerId,
  catalogItem,
  title,
  subtitle,
  detailHref,
  onOpenDetail,
  connected = false,
  isOAuthBusy = false,
  statusDotClass,
  onConnectOAuth,
  onConnectSecretKey,
}: PluginRowCardProps) {
  return (
    <div className="group relative flex min-h-16 items-center gap-3 rounded-2xl p-2 transition-colors duration-150 hover:bg-gemini-surface-hover focus-within:bg-gemini-surface-hover motion-reduce:transition-none">
      {detailHref ? (
        <Link
          href={detailHref}
          aria-label={`View ${title} details`}
          className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        />
      ) : (
        <button
          type="button"
          onClick={onOpenDetail}
          aria-label={`View ${title} details`}
          className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        />
      )}

      <PluginSquircleIcon
        providerId={providerId}
        size="md"
        statusDotClass={statusDotClass}
        className="pointer-events-none"
      />

      <div className="pointer-events-none min-w-0 flex-1">
        <p className="truncate text-[16px] font-medium leading-6 text-gemini-text">
          {title}
        </p>
        <p className="truncate text-[14px] font-normal leading-[1.45] text-gemini-text-subtle">
          {subtitle}
        </p>
      </div>

      {connected && detailHref ? (
        <Link
          href={detailHref}
          aria-label={`Manage ${title}`}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "relative z-10 size-9 shrink-0 rounded-full text-gemini-text hover:bg-gemini-surface-hover",
          )}
        >
          <Check className="size-4.5 text-emerald-500" />
        </Link>
      ) : catalogItem && onConnectOAuth && onConnectSecretKey ? (
        <ConnectPluginControl
          item={catalogItem}
          variant="icon"
          isOAuthBusy={isOAuthBusy}
          ariaLabel={`Connect ${title}`}
          onConnectOAuth={onConnectOAuth}
          onConnectSecretKey={onConnectSecretKey}
        />
      ) : null}
    </div>
  );
});
