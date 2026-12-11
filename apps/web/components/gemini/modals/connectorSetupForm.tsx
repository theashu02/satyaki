"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { cn } from "@repo/ui/utils";
import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";
import { renderProviderIcon } from "../chat/mcpToolCard";

export interface ConnectorSetupSubmission {
  catalogItem: McpConnectorCatalogItem;
  preset: McpConnectorPresetOption;
  name: string;
  url: string;
  command: string;
  args: string;
  token: string;
  oauthClientId: string;
  oauthClientSecret: string;
  oauthScopes: string;
  headers: string;
  env: Record<string, string>;
}

interface ConnectorSetupFormProps {
  catalogItem: McpConnectorCatalogItem;
  oauthCallbackUrl: string;
  isServerOAuthPreconfigured: boolean;
  isSubmitting: boolean;
  onCancel: () => void;
  onError: (message: string | null) => void;
  onSubmit: (payload: ConnectorSetupSubmission) => Promise<void>;
}

export function ConnectorSetupForm({
  catalogItem,
  oauthCallbackUrl,
  isServerOAuthPreconfigured,
  isSubmitting,
  onCancel,
  onError,
  onSubmit,
}: ConnectorSetupFormProps) {
  const initialPreset = catalogItem.presets[0] ?? null;
  const [selectedPreset, setSelectedPreset] =
    useState<McpConnectorPresetOption | null>(initialPreset);
  const [nameInput, setNameInput] = useState(
    initialPreset?.label ?? catalogItem.name,
  );
  const [urlInput, setUrlInput] = useState(
    initialPreset?.url ?? catalogItem.defaultUrl ?? "",
  );
  const [commandInput, setCommandInput] = useState(
    initialPreset?.command ?? "npx",
  );
  const [argsInput, setArgsInput] = useState(
    initialPreset?.args?.join(" ") ?? "",
  );
  const [tokenInput, setTokenInput] = useState("");
  const [oauthClientIdInput, setOauthClientIdInput] = useState("");
  const [oauthClientSecretInput, setOauthClientSecretInput] = useState("");
  const [oauthScopesInput, setOauthScopesInput] = useState(
    initialPreset?.defaultOAuthScopes?.join(", ") ?? "",
  );
  const [headersInput, setHeadersInput] = useState("");
  const [envInputs, setEnvInputs] = useState<Record<string, string>>({});
  const [revealSecret, setRevealSecret] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!selectedPreset) return null;

  const selectPresetOption = (preset: McpConnectorPresetOption) => {
    setSelectedPreset(preset);
    setNameInput(preset.label);
    setUrlInput(preset.url ?? "");
    setCommandInput(preset.command ?? "npx");
    setArgsInput(preset.args?.join(" ") ?? "");
    setTokenInput("");
    setOauthClientIdInput("");
    setOauthClientSecretInput("");
    setOauthScopesInput(preset.defaultOAuthScopes?.join(", ") ?? "");
    setEnvInputs({});
    onError(null);
  };

  const handleCopyCallbackUrl = async () => {
    try {
      await navigator.clipboard.writeText(oauthCallbackUrl);
      setCopiedCallback(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedCallback(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // Clipboard API unavailable in non-secure contexts
    }
  };

  const needsOAuthCredentials =
    selectedPreset.authMode === "oauth" &&
    Boolean(selectedPreset.requiresOAuthClientCredentials);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onCancel}
            aria-label="Back to connectors"
            className="rounded-full text-gemini-text-muted hover:text-gemini-text"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <span className="flex size-8 items-center justify-center rounded-xl bg-gemini-surface text-gemini-accent">
            {renderProviderIcon(catalogItem.providerId, "size-4")}
          </span>
          <div>
            <h4 className="text-sm font-medium text-gemini-text">
              Connect {catalogItem.name}
            </h4>
            <p className="text-xs text-gemini-text-subtle">
              {selectedPreset.description}
            </p>
          </div>
        </div>
      </div>

      {catalogItem.presets.length > 1 ? (
        <div className="flex flex-wrap gap-1.5">
          {catalogItem.presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => selectPresetOption(preset)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors duration-150 motion-reduce:transition-none",
                selectedPreset.id === preset.id
                  ? "border-gemini-accent bg-gemini-surface-active text-gemini-surface-active-fg"
                  : "border-gemini-border bg-gemini-bg text-gemini-text-muted hover:text-gemini-text",
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="space-y-3 rounded-2xl border border-gemini-border/70 bg-gemini-surface/50 p-4">
        <div>
          <label className="mb-1 block text-xs text-gemini-text-muted">
            Display name
          </label>
          <Input
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder={selectedPreset.label}
            className="h-9 rounded-xl border-gemini-border bg-gemini-bg text-sm"
          />
        </div>

        {selectedPreset.transport === "http" ? (
          <div>
            <label className="mb-1 block text-xs text-gemini-text-muted">
              MCP Endpoint URL
            </label>
            <Input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://..."
              className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-gemini-text-muted">
                Executable
              </label>
              <Input
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="npx"
                className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-gemini-text-muted">
                Arguments
              </label>
              <Input
                value={argsInput}
                onChange={(e) => setArgsInput(e.target.value)}
                placeholder="-y mongodb-mcp-server@latest --readOnly"
                className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs"
              />
            </div>
          </div>
        )}

        {needsOAuthCredentials ? (
          <div className="space-y-2.5 border-t border-gemini-border/50 pt-2.5">
            {selectedPreset.oauthSetupHelp ? (
              <p className="text-[11.5px] leading-relaxed text-gemini-text-subtle">
                {selectedPreset.oauthSetupHelp}
              </p>
            ) : null}

            <div>
              <label className="mb-1 block text-xs text-gemini-text-muted">
                Redirect URL
              </label>
              <div className="flex items-center gap-1.5">
                <Input
                  readOnly
                  value={oauthCallbackUrl}
                  aria-label="OAuth Redirect URL"
                  className="h-9 rounded-xl border-gemini-border bg-gemini-bg/70 font-mono text-xs text-gemini-text-muted"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => void handleCopyCallbackUrl()}
                  aria-label="Copy OAuth Redirect URL"
                  className="size-9 shrink-0 rounded-xl border-gemini-border bg-gemini-bg"
                >
                  {copiedCallback ? (
                    <Check className="size-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="size-3.5 text-gemini-text-muted" />
                  )}
                </Button>
              </div>
            </div>

            {isServerOAuthPreconfigured ? (
              <p className="text-xs text-emerald-500">
                Server OAuth credentials are already configured. Leave blank to
                use them or enter app credentials to override.
              </p>
            ) : null}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-gemini-text-muted">
                  OAuth Client ID
                </label>
                <Input
                  value={oauthClientIdInput}
                  onChange={(e) => setOauthClientIdInput(e.target.value)}
                  placeholder="1234567890.1234567890"
                  className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs text-gemini-text-muted">
                    OAuth Client Secret
                  </label>
                  <button
                    type="button"
                    onClick={() => setRevealSecret((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-gemini-text-subtle hover:text-gemini-text"
                  >
                    {revealSecret ? (
                      <EyeOff className="size-3" />
                    ) : (
                      <Eye className="size-3" />
                    )}
                  </button>
                </div>
                <Input
                  type={revealSecret ? "text" : "password"}
                  value={oauthClientSecretInput}
                  onChange={(e) => setOauthClientSecretInput(e.target.value)}
                  placeholder="Slack App Client Secret"
                  className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-gemini-text-muted">
                User Scopes
              </label>
              <Input
                value={oauthScopesInput}
                onChange={(e) => setOauthScopesInput(e.target.value)}
                placeholder="channels:read, channels:history, users:read, search:read.public"
                className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs"
              />
            </div>
          </div>
        ) : null}

        {selectedPreset.authMode === "token" ? (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs text-gemini-text-muted">
                Access / API Token
              </label>
              <button
                type="button"
                onClick={() => setRevealSecret((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-gemini-text-subtle hover:text-gemini-text"
              >
                {revealSecret ? (
                  <>
                    <EyeOff className="size-3" />
                    <span>Hide</span>
                  </>
                ) : (
                  <>
                    <Eye className="size-3" />
                    <span>Show</span>
                  </>
                )}
              </button>
            </div>
            <Input
              type={revealSecret ? "text" : "password"}
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder={selectedPreset.tokenPlaceholder ?? "Bearer token"}
              className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs"
            />
            {selectedPreset.tokenHelp ? (
              <p className="mt-1 text-[11px] text-gemini-text-subtle">
                {selectedPreset.tokenHelp}
              </p>
            ) : null}
          </div>
        ) : null}

        {selectedPreset.authMode === "headers" ? (
          <div>
            <label className="mb-1 block text-xs text-gemini-text-muted">
              Custom HTTP Headers (optional, one per line: Header: value)
            </label>
            <Input
              value={headersInput}
              onChange={(e) => setHeadersInput(e.target.value)}
              placeholder="X-API-Key: your-secret"
              className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs"
            />
          </div>
        ) : null}

        {selectedPreset.envKeys?.map((envSpec) => (
          <div key={envSpec.key}>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs text-gemini-text-muted">
                {envSpec.label}
              </label>
              {envSpec.secret ? (
                <button
                  type="button"
                  onClick={() => setRevealSecret((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-gemini-text-subtle hover:text-gemini-text"
                >
                  {revealSecret ? (
                    <EyeOff className="size-3" />
                  ) : (
                    <Eye className="size-3" />
                  )}
                </button>
              ) : null}
            </div>
            <Input
              type={envSpec.secret && !revealSecret ? "password" : "text"}
              value={envInputs[envSpec.key] ?? ""}
              onChange={(e) =>
                setEnvInputs((prev) => ({
                  ...prev,
                  [envSpec.key]: e.target.value,
                }))
              }
              placeholder={envSpec.placeholder}
              className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs"
            />
          </div>
        ))}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className="rounded-full text-xs text-gemini-text-muted"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isSubmitting}
            onClick={() =>
              void onSubmit({
                catalogItem,
                preset: selectedPreset,
                name: nameInput,
                url: urlInput,
                command: commandInput,
                args: argsInput,
                token: tokenInput,
                oauthClientId: oauthClientIdInput,
                oauthClientSecret: oauthClientSecretInput,
                oauthScopes: oauthScopesInput,
                headers: headersInput,
                env: envInputs,
              })
            }
            className="rounded-full bg-gemini-accent px-4 text-xs text-gemini-accent-fg hover:bg-gemini-accent/90"
          >
            {isSubmitting ? (
              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="mr-1.5 size-3.5" />
            )}
            <span>
              {selectedPreset.authMode === "oauth"
                ? "Save & Authorize"
                : "Save & Connect"}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
