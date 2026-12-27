"use client";

import { ExternalLink, KeyRound, Loader2, Plus } from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { cn } from "@repo/ui/utils";
import type { McpConnectorCatalogItem } from "@satyaki/types";
import { CONNECT_PLUGIN_BUTTON_STYLES } from "@/css/views.styles";
import { splitConnectorPresets } from "@/lib/mcp/connectorViews";

function ConnectOptionsMenuContent({
  onConnectOAuth,
  onConnectSecretKey,
  isOAuthBusy,
}: {
  onConnectOAuth: () => void;
  onConnectSecretKey: () => void;
  isOAuthBusy: boolean;
}) {
  const OAuthIcon = isOAuthBusy ? Loader2 : ExternalLink;

  return (
    <DropdownMenuContent
      align="end"
      sideOffset={6}
      className={CONNECT_PLUGIN_BUTTON_STYLES.menuContent}
    >
      <DropdownMenuItem
        disabled={isOAuthBusy}
        onClick={onConnectOAuth}
        className={CONNECT_PLUGIN_BUTTON_STYLES.menuItem}
      >
        <OAuthIcon
          className={
            isOAuthBusy
              ? CONNECT_PLUGIN_BUTTON_STYLES.menuIconSpin
              : CONNECT_PLUGIN_BUTTON_STYLES.menuIcon
          }
        />
        <span className={CONNECT_PLUGIN_BUTTON_STYLES.menuTextWrap}>
          <span className={CONNECT_PLUGIN_BUTTON_STYLES.menuTitle}>Connect with OAuth</span>
          <span className={CONNECT_PLUGIN_BUTTON_STYLES.menuDesc}>
            Authorize directly in browser
          </span>
        </span>
      </DropdownMenuItem>

      <DropdownMenuItem
        onClick={onConnectSecretKey}
        className={CONNECT_PLUGIN_BUTTON_STYLES.menuItem}
      >
        <KeyRound className={CONNECT_PLUGIN_BUTTON_STYLES.menuIcon} />
        <span className={CONNECT_PLUGIN_BUTTON_STYLES.menuTextWrap}>
          <span className={CONNECT_PLUGIN_BUTTON_STYLES.menuTitle}>Via secret key</span>
          <span className={CONNECT_PLUGIN_BUTTON_STYLES.menuDesc}>API key, token, or config</span>
        </span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}

interface ConnectPluginControlProps {
  item: McpConnectorCatalogItem;
  variant: "icon" | "pill";
  label?: string;
  ariaLabel?: string;
  isOAuthBusy?: boolean;
  className?: string;
  onConnectOAuth: () => void;
  onConnectSecretKey: () => void;
}

export function ConnectPluginControl({
  item,
  variant,
  label = "+ Connect",
  ariaLabel,
  isOAuthBusy = false,
  className,
  onConnectOAuth,
  onConnectSecretKey,
}: ConnectPluginControlProps) {
  const { oauthPreset, nonOAuthPresets } = splitConnectorPresets(item);
  const hasBothFlows = Boolean(oauthPreset) && nonOAuthPresets.length > 0;
  const isIcon = variant === "icon";

  const triggerBody = isIcon ? (
    isOAuthBusy ? (
      <Loader2 className={CONNECT_PLUGIN_BUTTON_STYLES.iconSpinner} />
    ) : (
      <Plus className={CONNECT_PLUGIN_BUTTON_STYLES.plusIcon} />
    )
  ) : isOAuthBusy ? (
    <>
      <Loader2 className={CONNECT_PLUGIN_BUTTON_STYLES.pillSpinner} />
      <span>Authorizing...</span>
    </>
  ) : (
    <span>{label}</span>
  );

  const buttonProps = {
    type: "button" as const,
    variant: isIcon ? ("ghost" as const) : ("default" as const),
    size: isIcon ? ("icon" as const) : ("default" as const),
    disabled: isOAuthBusy,
    "aria-label": ariaLabel ?? `Connect ${item.name}`,
    className: cn(
      isIcon ? CONNECT_PLUGIN_BUTTON_STYLES.triggerIcon : CONNECT_PLUGIN_BUTTON_STYLES.triggerPill,
      className,
    ),
  };

  if (hasBothFlows) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button {...buttonProps}>{triggerBody}</Button>} />
        <ConnectOptionsMenuContent
          isOAuthBusy={isOAuthBusy}
          onConnectOAuth={onConnectOAuth}
          onConnectSecretKey={onConnectSecretKey}
        />
      </DropdownMenu>
    );
  }

  return (
    <Button {...buttonProps} onClick={oauthPreset ? onConnectOAuth : onConnectSecretKey}>
      {triggerBody}
    </Button>
  );
}
