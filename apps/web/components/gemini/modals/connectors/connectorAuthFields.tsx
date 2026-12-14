"use client";

import { Check, Copy, Eye, EyeOff } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import type { McpConnectorPresetOption } from "@satyaki/types";
import { useClipboardCopy } from "@/common/hooks/useClipboardCopy";

interface ConnectorAuthFieldsProps {
  selectedPreset: McpConnectorPresetOption;
  oauthCallbackUrl: string;
  isServerOAuthPreconfigured: boolean;
  revealSecret: boolean;
  onToggleRevealSecret: () => void;
  oauthClientId: string;
  onOAuthClientIdChange: (value: string) => void;
  oauthClientSecret: string;
  onOAuthClientSecretChange: (value: string) => void;
  oauthScopes: string;
  onOAuthScopesChange: (value: string) => void;
  token: string;
  onTokenChange: (value: string) => void;
  headers: string;
  onHeadersChange: (value: string) => void;
  env: Record<string, string>;
  onEnvChange: (key: string, value: string) => void;
}

export function ConnectorAuthFields({
  selectedPreset,
  oauthCallbackUrl,
  isServerOAuthPreconfigured,
  revealSecret,
  onToggleRevealSecret,
  oauthClientId,
  onOAuthClientIdChange,
  oauthClientSecret,
  onOAuthClientSecretChange,
  oauthScopes,
  onOAuthScopesChange,
  token,
  onTokenChange,
  headers,
  onHeadersChange,
  env,
  onEnvChange,
}: ConnectorAuthFieldsProps) {
  const { copied: copiedCallback, copyText } = useClipboardCopy(1800);

  const needsOAuthCredentials =
    selectedPreset.authMode === "oauth" &&
    Boolean(selectedPreset.requiresOAuthClientCredentials);

  return (
    <>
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
                onClick={() => void copyText(oauthCallbackUrl)}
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
                value={oauthClientId}
                onChange={(e) => onOAuthClientIdChange(e.target.value)}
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
                  onClick={onToggleRevealSecret}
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
                value={oauthClientSecret}
                onChange={(e) => onOAuthClientSecretChange(e.target.value)}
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
              value={oauthScopes}
              onChange={(e) => onOAuthScopesChange(e.target.value)}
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
              onClick={onToggleRevealSecret}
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
            value={token}
            onChange={(e) => onTokenChange(e.target.value)}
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
            value={headers}
            onChange={(e) => onHeadersChange(e.target.value)}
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
                onClick={onToggleRevealSecret}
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
            value={env[envSpec.key] ?? ""}
            onChange={(e) => onEnvChange(envSpec.key, e.target.value)}
            placeholder={envSpec.placeholder}
            className="h-9 rounded-xl border-gemini-border bg-gemini-bg font-mono text-xs"
          />
        </div>
      ))}
    </>
  );
}
