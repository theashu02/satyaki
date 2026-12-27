"use client";

import { memo } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { buttonVariants } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type { McpConnectorCatalogItem, McpProviderId } from "@satyaki/types";
import { PLUGIN_CARD_STYLES } from "@/css/views.styles";
import { renderProviderIcon } from "../../shared/mcpProviderIcon";
import { ConnectPluginControl } from "./connectPluginButton";

const SQUIRCLE_SIZES = {
  sm: { box: PLUGIN_CARD_STYLES.sizeSm, icon: PLUGIN_CARD_STYLES.iconSm },
  md: { box: PLUGIN_CARD_STYLES.sizeMd, icon: PLUGIN_CARD_STYLES.iconMd },
  lg: { box: PLUGIN_CARD_STYLES.sizeLg, icon: PLUGIN_CARD_STYLES.iconLg },
} as const;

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
  const { box, icon } = SQUIRCLE_SIZES[size];

  return (
    <span
      className={cn(
        PLUGIN_CARD_STYLES.squircle,
        box,
        PLUGIN_CARD_STYLES.tones[providerId],
        className,
      )}
    >
      {renderProviderIcon(providerId, icon)}
      {statusDotClass ? (
        <span aria-hidden="true" className={cn(PLUGIN_CARD_STYLES.statusDot, statusDotClass)} />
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
    <div className={PLUGIN_CARD_STYLES.row}>
      {detailHref ? (
        <Link
          href={detailHref}
          prefetch={false}
          className={PLUGIN_CARD_STYLES.overlay}
        />
      ) : (
        <button
          onClick={onOpenDetail}
          className={PLUGIN_CARD_STYLES.overlay}
        />
      )}

      <PluginSquircleIcon
        providerId={providerId}
        size="md"
        statusDotClass={statusDotClass}
        className={PLUGIN_CARD_STYLES.noPointer}
      />

      <div className={PLUGIN_CARD_STYLES.textWrap}>
        <p className={PLUGIN_CARD_STYLES.title}>{title}</p>
        <p className={PLUGIN_CARD_STYLES.subtitle}>{subtitle}</p>
      </div>

      {connected && detailHref ? (
        <Link
          href={detailHref}
          prefetch={false}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            PLUGIN_CARD_STYLES.manageLink,
          )}
        >
          <Check className={PLUGIN_CARD_STYLES.checkIcon} />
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
