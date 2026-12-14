"use client";

import { useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { cn } from "@repo/ui/utils";
import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";
import { renderProviderIcon } from "../../shared/mcpProviderIcon";
import { ConnectorAuthFields } from "./connectorAuthFields";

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

        <ConnectorAuthFields
          selectedPreset={selectedPreset}
          oauthCallbackUrl={oauthCallbackUrl}
          isServerOAuthPreconfigured={isServerOAuthPreconfigured}
          revealSecret={revealSecret}
          onToggleRevealSecret={() => setRevealSecret((v) => !v)}
          oauthClientId={oauthClientIdInput}
          onOAuthClientIdChange={setOauthClientIdInput}
          oauthClientSecret={oauthClientSecretInput}
          onOAuthClientSecretChange={setOauthClientSecretInput}
          oauthScopes={oauthScopesInput}
          onOAuthScopesChange={setOauthScopesInput}
          token={tokenInput}
          onTokenChange={setTokenInput}
          headers={headersInput}
          onHeadersChange={setHeadersInput}
          env={envInputs}
          onEnvChange={(key, val) =>
            setEnvInputs((prev) => ({
              ...prev,
              [key]: val,
            }))
          }
        />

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
