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
import { splitConnectorPresets } from "@/lib/mcp/connectorViews";

interface ConnectOptionsMenuContentProps {
  onConnectOAuth: () => void;
  onConnectSecretKey: () => void;
  isOAuthBusy: boolean;
}

function ConnectOptionsMenuContent({
  onConnectOAuth,
  onConnectSecretKey,
  isOAuthBusy,
}: ConnectOptionsMenuContentProps) {
  return (
    <DropdownMenuContent
      align="end"
      sideOffset={6}
      className="w-64 rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated p-1.5 shadow-xl ring-0"
    >
      <DropdownMenuItem
        disabled={isOAuthBusy}
        onClick={onConnectOAuth}
        className="items-start gap-2.5 rounded-xl px-3 py-2 text-gemini-text focus:bg-gemini-surface-hover"
      >
        {isOAuthBusy ? (
          <Loader2 className="mt-0.5 size-4 animate-spin text-gemini-text-muted" />
        ) : (
          <ExternalLink className="mt-0.5 size-4 text-gemini-text-muted" />
        )}
        <span className="min-w-0">
          <span className="block text-sm font-medium leading-tight">
            Connect with OAuth
          </span>
          <span className="mt-0.5 block text-xs text-gemini-text-subtle">
            Authorize directly in browser
          </span>
        </span>
      </DropdownMenuItem>

      <DropdownMenuItem
        onClick={onConnectSecretKey}
        className="items-start gap-2.5 rounded-xl px-3 py-2 text-gemini-text focus:bg-gemini-surface-hover"
      >
        <KeyRound className="mt-0.5 size-4 text-gemini-text-muted" />
        <span className="min-w-0">
          <span className="block text-sm font-medium leading-tight">
            Via secret key
          </span>
          <span className="mt-0.5 block text-xs text-gemini-text-subtle">
            API key, token, or config
          </span>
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

/**
 * Renders a 2-option menu (OAuth / Secret key) when both flows exist for a connector,
 * or directly invokes the sole available flow when only one exists.
 */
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
  const triggerAriaLabel = ariaLabel ?? `Connect ${item.name}`;

  const renderTriggerBody = () => {
    if (variant === "icon") {
      return isOAuthBusy ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Plus className="size-5 stroke-[1.75]" />
      );
    }

    return isOAuthBusy ? (
      <>
        <Loader2 className="size-3.5 animate-spin" />
        <span>Authorizing...</span>
      </>
    ) : (
      <span>{label}</span>
    );
  };

  const triggerClass =
    variant === "icon"
      ? cn(
          "relative z-10 size-9 shrink-0 rounded-full text-gemini-text-muted transition-colors duration-150 hover:bg-gemini-surface-hover hover:text-gemini-text motion-reduce:transition-none",
          className,
        )
      : cn(
          "h-9 gap-1.5 rounded-full bg-button-primary px-4 text-sm font-normal text-button-primary-foreground hover:bg-button-primary/90",
          className,
        );

  if (hasBothFlows) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant={variant === "icon" ? "ghost" : "default"}
              size={variant === "icon" ? "icon" : "default"}
              disabled={isOAuthBusy}
              aria-label={triggerAriaLabel}
              className={triggerClass}
            >
              {renderTriggerBody()}
            </Button>
          }
        />
        <ConnectOptionsMenuContent
          isOAuthBusy={isOAuthBusy}
          onConnectOAuth={onConnectOAuth}
          onConnectSecretKey={onConnectSecretKey}
        />
      </DropdownMenu>
    );
  }

  return (
    <Button
      type="button"
      variant={variant === "icon" ? "ghost" : "default"}
      size={variant === "icon" ? "icon" : "default"}
      disabled={isOAuthBusy}
      aria-label={triggerAriaLabel}
      onClick={oauthPreset ? onConnectOAuth : onConnectSecretKey}
      className={triggerClass}
    >
      {renderTriggerBody()}
    </Button>
  );
}
