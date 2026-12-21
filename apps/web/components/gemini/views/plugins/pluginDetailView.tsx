"use client";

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
import type {
  McpConnectionPublic,
  McpConnectorCatalogItem,
} from "@satyaki/types";
import { getConnectorStatusPresentation, splitConnectorPresets } from "@/lib/mcp/connectorViews";
import { renderProviderIcon } from "../../shared/mcpProviderIcon";
import { ConnectPluginControl } from "./connectPluginButton";
import { PluginSquircleIcon } from "./pluginCard";
import { getPluginMeta, isSafeHttpUrl } from "./pluginCatalogMeta";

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
  const statusMeta = primaryConn
    ? getConnectorStatusPresentation(primaryConn.status)
    : null;
  const liveTools = primaryConn?.tools ?? [];
  const docsUrl = isSafeHttpUrl(item.docsUrl)
    ? item.docsUrl
    : isSafeHttpUrl(meta.websiteUrl)
      ? meta.websiteUrl
      : undefined;
  const websiteUrl = isSafeHttpUrl(meta.websiteUrl) ? meta.websiteUrl : undefined;
  const transportLabel =
    item.defaultTransport === "http" ? "Streamable HTTP" : "Local stdio";
  const authLabel = item.supportedAuthModes
    .map((mode) =>
      mode === "oauth"
        ? "OAuth 2.1"
        : mode === "token"
          ? "Bearer Token"
          : mode === "headers"
            ? "HTTP Headers"
            : "Local stdio",
    )
    .join(", ");

  return (
    <div className="space-y-8 pb-8 pt-2">
      {/* Hero header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <PluginSquircleIcon
            providerId={item.providerId}
            size="lg"
            statusDotClass={statusMeta?.dotClass}
          />
          <div className="min-w-0">
            <h1 className="truncate text-[20px] font-medium leading-tight text-gemini-text">
              {item.name}
            </h1>
            <p className="mt-1 truncate text-sm text-gemini-text-subtle">
              By {meta.publisher} · {meta.tagline}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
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
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="More actions"
                  className="size-9 rounded-full text-gemini-text-muted hover:bg-gemini-surface-hover hover:text-gemini-text"
                >
                  <MoreHorizontal className="size-4.5" />
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className="w-48 rounded-2xl border border-gemini-border/80 bg-gemini-surface-elevated p-1.5 shadow-xl ring-0"
            >
              {primaryConn ? (
                <>
                  <DropdownMenuItem
                    disabled={isRefreshing || isBusy}
                    onClick={() => onRefresh(primaryConn.id)}
                    className="gap-2 rounded-xl px-3 py-2 text-sm text-gemini-text"
                  >
                    <RefreshCw
                      className={cn(
                        "size-4",
                        isRefreshing && "animate-spin",
                      )}
                    />
                    <span>Refresh tools</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1 bg-gemini-border/60" />
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={isBusy}
                    onClick={() => onDelete(primaryConn.id)}
                    className="gap-2 rounded-xl px-3 py-2 text-sm"
                  >
                    <Trash2 className="size-4" />
                    <span>Disconnect</span>
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  {oauthPreset ? (
                    <DropdownMenuItem
                      disabled={isOAuthBusy}
                      onClick={onConnectOAuth}
                      className="gap-2 rounded-xl px-3 py-2 text-sm text-gemini-text"
                    >
                      <ExternalLink className="size-4 text-gemini-text-muted" />
                      <span>Connect with OAuth</span>
                    </DropdownMenuItem>
                  ) : null}
                  {nonOAuthPresets.length > 0 ? (
                    <DropdownMenuItem
                      onClick={onConnectSecretKey}
                      className="gap-2 rounded-xl px-3 py-2 text-sm text-gemini-text"
                    >
                      <KeyRound className="size-4 text-gemini-text-muted" />
                      <span>Via secret key</span>
                    </DropdownMenuItem>
                  ) : null}
                </>
              )}
              {docsUrl ? (
                <DropdownMenuItem
                  render={
                    <a
                      href={docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  }
                  className="gap-2 rounded-xl px-3 py-2 text-sm text-gemini-text"
                >
                  <ExternalLink className="size-4 text-gemini-text-muted" />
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

      {/* Ambient starter prompts showcase */}
      {meta.starterPrompts.length > 0 ? (
        <div
          className="relative overflow-hidden rounded-2xl border border-gemini-border/70 p-6 sm:px-14 sm:py-8"
          style={{
            background:
              "radial-gradient(120% 100% at 15% 10%, color-mix(in srgb, var(--gemini-brand-blue) 28%, var(--gemini-surface)) 0%, transparent 62%), radial-gradient(100% 100% at 88% 85%, color-mix(in srgb, var(--gemini-brand-purple) 26%, var(--gemini-surface)) 0%, transparent 60%), var(--gemini-surface)",
          }}
        >
          <div className="mx-auto flex max-w-lg flex-col gap-3">
            {meta.starterPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onTryPrompt(prompt, primaryConn?.id)}
                className="group flex w-full items-center justify-between gap-3 rounded-xl border border-gemini-border/70 bg-gemini-bg/85 px-4 py-3 text-left text-sm leading-snug text-gemini-text backdrop-blur-md transition-colors duration-150 hover:bg-gemini-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none"
              >
                <span className="min-w-0 flex-1">
                  <span className="mr-1.5 inline-flex items-center gap-1 align-middle font-medium leading-none text-gemini-accent">
                    {renderProviderIcon(item.providerId, "size-3.5 shrink-0")}
                    <span>{item.name}</span>
                  </span>
                  <span className="align-middle text-gemini-text">
                    {prompt}
                  </span>
                </span>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gemini-surface text-gemini-text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-gemini-text motion-reduce:transition-none">
                  <ArrowRight className="size-3.5" />
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Overview description */}
      <div className="space-y-3 text-[15px] leading-relaxed text-gemini-text-muted">
        {meta.overview.map((paragraph, idx) => (
          <p key={idx}>{paragraph}</p>
        ))}
      </div>

      {/* Connected tools or preview skills */}
      <section className="space-y-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[18px] font-medium leading-6 text-gemini-text">
            {liveTools.length > 0 ? "Tools" : "Capabilities"}
          </h2>
          <span className="text-sm text-gemini-text-subtle">
            {liveTools.length > 0 ? liveTools.length : meta.skills.length}
          </span>
        </div>

        <div className="space-y-1">
          {liveTools.length > 0
            ? liveTools.map((tool) => (
                <div
                  key={tool.publicName}
                  className="flex items-start gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-gemini-surface-hover"
                >
                  <PluginSquircleIcon
                    providerId={item.providerId}
                    size="sm"
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-sm font-medium text-gemini-text">
                      {tool.name}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-gemini-text-subtle">
                      {tool.description || "Exposed MCP tool"}
                    </p>
                  </div>
                </div>
              ))
            : meta.skills.map((skill) => (
                <div
                  key={skill.id}
                  className="flex items-start gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-gemini-surface-hover"
                >
                  <PluginSquircleIcon
                    providerId={item.providerId}
                    size="sm"
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gemini-text">
                      {skill.name}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-gemini-text-subtle">
                      {skill.description}
                    </p>
                  </div>
                </div>
              ))}
        </div>
      </section>

      {/* Information metadata table */}
      <section className="space-y-3">
        <h2 className="border-b border-gemini-border/70 pb-3 text-[18px] font-medium leading-6 text-gemini-text">
          Information
        </h2>

        <dl className="space-y-3 text-sm">
          <div className="grid grid-cols-[140px_1fr] items-center gap-4">
            <dt className="text-gemini-text-subtle">Developer</dt>
            <dd className="text-gemini-text">{meta.publisher}</dd>
          </div>
          <div className="grid grid-cols-[140px_1fr] items-center gap-4">
            <dt className="text-gemini-text-subtle">Category</dt>
            <dd className="text-gemini-text">{meta.categoryLabel}</dd>
          </div>
          <div className="grid grid-cols-[140px_1fr] items-center gap-4">
            <dt className="text-gemini-text-subtle">Transport</dt>
            <dd className="text-gemini-text">{transportLabel}</dd>
          </div>
          <div className="grid grid-cols-[140px_1fr] items-center gap-4">
            <dt className="text-gemini-text-subtle">Authentication</dt>
            <dd className="text-gemini-text">{authLabel}</dd>
          </div>
          <div className="grid grid-cols-[140px_1fr] items-center gap-4">
            <dt className="text-gemini-text-subtle">Version</dt>
            <dd className="font-mono text-xs text-gemini-text">{meta.version}</dd>
          </div>
          {websiteUrl ? (
            <div className="grid grid-cols-[140px_1fr] items-center gap-4">
              <dt className="text-gemini-text-subtle">Website</dt>
              <dd>
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${item.name} website`}
                  className="inline-flex items-center gap-1 text-gemini-text hover:text-gemini-accent"
                >
                  <ExternalLink className="size-3.5" />
                </a>
              </dd>
            </div>
          ) : null}
          {docsUrl ? (
            <div className="grid grid-cols-[140px_1fr] items-center gap-4">
              <dt className="text-gemini-text-subtle">Documentation</dt>
              <dd>
                <a
                  href={docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${item.name} documentation`}
                  className="inline-flex items-center gap-1 text-gemini-text hover:text-gemini-accent"
                >
                  <ExternalLink className="size-3.5" />
                </a>
              </dd>
            </div>
          ) : null}
        </dl>
      </section>

      <p className="border-t border-gemini-border/60 pt-4 text-xs leading-relaxed text-gemini-text-subtle">
        When connected to {item.name}, Satyaki shares only the tool calls and
        prompts needed to fulfill your requests. You can toggle access or
        disconnect at any time from Manage.
      </p>
    </div>
  );
}
