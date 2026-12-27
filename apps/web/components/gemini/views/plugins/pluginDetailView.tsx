"use client";

import type { ReactNode } from "react";
import {
  ArrowRight,
  ExternalLink,
  KeyRound,
  MoreHorizontal,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Switch } from "@repo/ui/switch";
import { cn } from "@repo/ui/utils";
import type { McpConnectionPublic, McpConnectorCatalogItem } from "@satyaki/types";
import { safeWebHref } from "@/common/utils/url";
import { PLUGIN_DETAIL_VIEW_STYLES } from "@/css/views.styles";
import { getConnectorStatusPresentation, splitConnectorPresets } from "@/lib/mcp/connectorViews";
import { renderProviderIcon } from "../../shared/mcpProviderIcon";
import { ConnectPluginControl } from "./connectPluginButton";
import { PluginSquircleIcon } from "./pluginCard";
import { getPluginMeta } from "./pluginCatalogMeta";

const AUTH_MODE_LABELS: Record<string, string> = {
  oauth: "OAuth 2.1",
  token: "Bearer Token",
  headers: "HTTP Headers",
  none: "Local stdio",
};

const SHOWCASE_BACKGROUND =
  "radial-gradient(120% 100% at 15% 10%, color-mix(in srgb, var(--gemini-brand-blue) 28%, var(--gemini-surface)) 0%, transparent 62%), radial-gradient(100% 100% at 88% 85%, color-mix(in srgb, var(--gemini-brand-purple) 26%, var(--gemini-surface)) 0%, transparent 60%), var(--gemini-surface)";

interface PluginDetailViewProps {
  item: McpConnectorCatalogItem;
  connectedInstances: readonly McpConnectionPublic[];
  onConnectOAuth: () => void;
  onConnectSecretKey: () => void;
  onTryPrompt: (prompt: string, connectorId?: string) => void;
  onToggleEnabled: (connector: McpConnectionPublic) => void;
  onRefresh: (connectorId: string) => void;
  onDelete: (connectorId: string) => void;
  isOAuthBusy: boolean;
  isBusy: boolean;
  isRefreshing: boolean;
}

export function PluginDetailView({
  item,
  connectedInstances,
  onConnectOAuth,
  onConnectSecretKey,
  onTryPrompt,
  onToggleEnabled,
  onRefresh,
  onDelete,
  isOAuthBusy,
  isBusy,
  isRefreshing,
}: PluginDetailViewProps) {
  const meta = getPluginMeta(item);
  const { oauthPreset, nonOAuthPresets } = splitConnectorPresets(item);
  const primaryConn = connectedInstances[0] ?? null;
  const statusMeta = primaryConn ? getConnectorStatusPresentation(primaryConn.status) : null;
  const liveTools = primaryConn?.tools ?? [];
  const hasLiveTools = liveTools.length > 0;
  const websiteUrl = meta.websiteUrl ? safeWebHref(meta.websiteUrl) : undefined;
  const docsUrl = (item.docsUrl ? safeWebHref(item.docsUrl) : undefined) ?? websiteUrl;

  const capabilities = hasLiveTools
    ? liveTools.map((tool) => ({
        key: tool.publicName,
        name: tool.name,
        description: tool.description || "Exposed MCP tool",
        mono: true,
      }))
    : meta.skills.map((skill) => ({
        key: skill.id,
        name: skill.name,
        description: skill.description,
        mono: false,
      }));

  const infoRows: Array<{ label: string; value: ReactNode; mono?: boolean }> = [
    { label: "Developer", value: meta.publisher },
    { label: "Category", value: meta.categoryLabel },
    {
      label: "Transport",
      value: item.defaultTransport === "http" ? "Streamable HTTP" : "Local stdio",
    },
    {
      label: "Authentication",
      value: item.supportedAuthModes
        .map((mode) => AUTH_MODE_LABELS[mode] ?? "Local stdio")
        .join(", "),
    },
    { label: "Version", value: meta.version, mono: true },
  ];

  if (websiteUrl) {
    infoRows.push({
      label: "Website",
      value: (
        <a
          href={websiteUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${item.name} website`}
          className={PLUGIN_DETAIL_VIEW_STYLES.infoLink}
        >
          <ExternalLink className={PLUGIN_DETAIL_VIEW_STYLES.smallIcon} />
        </a>
      ),
    });
  }

  if (docsUrl) {
    infoRows.push({
      label: "Documentation",
      value: (
        <a
          href={docsUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${item.name} documentation`}
          className={PLUGIN_DETAIL_VIEW_STYLES.infoLink}
        >
          <ExternalLink className={PLUGIN_DETAIL_VIEW_STYLES.smallIcon} />
        </a>
      ),
    });
  }

  return (
    <div className={PLUGIN_DETAIL_VIEW_STYLES.root}>
      <div className={PLUGIN_DETAIL_VIEW_STYLES.header}>
        <div className={PLUGIN_DETAIL_VIEW_STYLES.lead}>
          <PluginSquircleIcon
            providerId={item.providerId}
            size="lg"
            statusDotClass={statusMeta?.dotClass}
          />
          <div className={PLUGIN_DETAIL_VIEW_STYLES.titleWrap}>
            <h1 className={PLUGIN_DETAIL_VIEW_STYLES.title}>{item.name}</h1>
            <p className={PLUGIN_DETAIL_VIEW_STYLES.subtitle}>
              By {meta.publisher} · {meta.tagline}
            </p>
          </div>
        </div>

        <div className={PLUGIN_DETAIL_VIEW_STYLES.actions}>
          {primaryConn ? (
            <Switch
              checked={primaryConn.enabled}
              disabled={isBusy}
              onCheckedChange={() => onToggleEnabled(primaryConn)}
              aria-label={`Toggle ${primaryConn.name}`}
            />
          ) : null}

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className={PLUGIN_DETAIL_VIEW_STYLES.moreBtn}
                >
                  <MoreHorizontal className={PLUGIN_DETAIL_VIEW_STYLES.moreIcon} />
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className={PLUGIN_DETAIL_VIEW_STYLES.menuContent}
            >
              {primaryConn ? (
                <>
                  <DropdownMenuItem
                    disabled={isRefreshing || isBusy}
                    onClick={() => onRefresh(primaryConn.id)}
                    className={PLUGIN_DETAIL_VIEW_STYLES.menuItem}
                  >
                    <RefreshCw
                      className={cn(
                        PLUGIN_DETAIL_VIEW_STYLES.menuIcon,
                        isRefreshing && PLUGIN_DETAIL_VIEW_STYLES.menuIconSpin,
                      )}
                    />
                    <span>Refresh tools</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className={PLUGIN_DETAIL_VIEW_STYLES.menuSeparator} />
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={isBusy}
                    onClick={() => onDelete(primaryConn.id)}
                    className={PLUGIN_DETAIL_VIEW_STYLES.menuItemDestructive}
                  >
                    <Trash2 className={PLUGIN_DETAIL_VIEW_STYLES.menuIcon} />
                    <span>Disconnect</span>
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  {oauthPreset ? (
                    <DropdownMenuItem
                      disabled={isOAuthBusy}
                      onClick={onConnectOAuth}
                      className={PLUGIN_DETAIL_VIEW_STYLES.menuItem}
                    >
                      <ExternalLink className={PLUGIN_DETAIL_VIEW_STYLES.menuIconMuted} />
                      <span>Connect with OAuth</span>
                    </DropdownMenuItem>
                  ) : null}
                  {nonOAuthPresets.length > 0 ? (
                    <DropdownMenuItem
                      onClick={onConnectSecretKey}
                      className={PLUGIN_DETAIL_VIEW_STYLES.menuItem}
                    >
                      <KeyRound className={PLUGIN_DETAIL_VIEW_STYLES.menuIconMuted} />
                      <span>Via secret key</span>
                    </DropdownMenuItem>
                  ) : null}
                </>
              )}
              {docsUrl ? (
                <DropdownMenuItem
                  render={<a href={docsUrl} target="_blank" rel="noopener noreferrer" />}
                  className={PLUGIN_DETAIL_VIEW_STYLES.menuItem}
                >
                  <ExternalLink className={PLUGIN_DETAIL_VIEW_STYLES.menuIconMuted} />
                  <span>Documentation</span>
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>

          <ConnectPluginControl
            item={item}
            variant="pill"
            label={primaryConn ? "Add connection" : "+ Connect"}
            isOAuthBusy={isOAuthBusy}
            onConnectOAuth={onConnectOAuth}
            onConnectSecretKey={onConnectSecretKey}
          />
        </div>
      </div>

      {meta.starterPrompts.length > 0 ? (
        <div
          className={PLUGIN_DETAIL_VIEW_STYLES.showcase}
          style={{ background: SHOWCASE_BACKGROUND }}
        >
          <div className={PLUGIN_DETAIL_VIEW_STYLES.promptsList}>
            {meta.starterPrompts.map((prompt) => (
              <button
                key={prompt}
                onClick={() => onTryPrompt(prompt, primaryConn?.id)}
                className={PLUGIN_DETAIL_VIEW_STYLES.promptBtn}
              >
                <span className={PLUGIN_DETAIL_VIEW_STYLES.promptTextWrap}>
                  <span className={PLUGIN_DETAIL_VIEW_STYLES.promptProvider}>
                    {renderProviderIcon(
                      item.providerId,
                      PLUGIN_DETAIL_VIEW_STYLES.promptProviderIcon,
                    )}
                    <span>{item.name}</span>
                  </span>
                  <span className={PLUGIN_DETAIL_VIEW_STYLES.promptText}>{prompt}</span>
                </span>
                <span className={PLUGIN_DETAIL_VIEW_STYLES.promptArrowWrap}>
                  <ArrowRight className={PLUGIN_DETAIL_VIEW_STYLES.smallIcon} />
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className={PLUGIN_DETAIL_VIEW_STYLES.overview}>
        {meta.overview.map((paragraph, idx) => (
          <p key={idx}>{paragraph}</p>
        ))}
      </div>

      <section className={PLUGIN_DETAIL_VIEW_STYLES.section}>
        <div className={PLUGIN_DETAIL_VIEW_STYLES.sectionHeader}>
          <h2 className={PLUGIN_DETAIL_VIEW_STYLES.sectionTitle}>
            {hasLiveTools ? "Tools" : "Capabilities"}
          </h2>
          <span className={PLUGIN_DETAIL_VIEW_STYLES.sectionCount}>{capabilities.length}</span>
        </div>

        <div className={PLUGIN_DETAIL_VIEW_STYLES.itemList}>
          {capabilities.map((entry) => (
            <div key={entry.key} className={PLUGIN_DETAIL_VIEW_STYLES.itemRow}>
              <PluginSquircleIcon
                providerId={item.providerId}
                size="sm"
                className={PLUGIN_DETAIL_VIEW_STYLES.itemTile}
              />
              <div className={PLUGIN_DETAIL_VIEW_STYLES.itemTextWrap}>
                <p
                  className={
                    entry.mono
                      ? PLUGIN_DETAIL_VIEW_STYLES.itemNameMono
                      : PLUGIN_DETAIL_VIEW_STYLES.itemName
                  }
                >
                  {entry.name}
                </p>
                <p className={PLUGIN_DETAIL_VIEW_STYLES.itemDesc}>{entry.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={PLUGIN_DETAIL_VIEW_STYLES.section}>
        <h2 className={PLUGIN_DETAIL_VIEW_STYLES.infoHeading}>Information</h2>
        <dl className={PLUGIN_DETAIL_VIEW_STYLES.infoList}>
          {infoRows.map((row) => (
            <div key={row.label} className={PLUGIN_DETAIL_VIEW_STYLES.infoRow}>
              <dt className={PLUGIN_DETAIL_VIEW_STYLES.infoTerm}>{row.label}</dt>
              <dd
                className={
                  row.mono
                    ? PLUGIN_DETAIL_VIEW_STYLES.infoValueMono
                    : PLUGIN_DETAIL_VIEW_STYLES.infoValue
                }
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <p className={PLUGIN_DETAIL_VIEW_STYLES.disclaimer}>
        When connected to {item.name}, Satyaki shares only the tool calls and prompts needed to
        fulfill your requests. You can toggle access or disconnect at any time from Manage.
      </p>
    </div>
  );
}
