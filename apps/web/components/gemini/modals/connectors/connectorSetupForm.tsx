"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
} from "@satyaki/types";
import { splitConnectorPresets } from "@/lib/mcp/connectorViews";
import { McpProviderTile } from "../../shared/mcpProviderIcon";
import { ConnectorAuthFields } from "./connectorAuthFields";
import { ConnectorField } from "./connectorField";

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
  excludeOAuthPresets?: boolean;
  onCancel: () => void;
  onError: (message: string | null) => void;
  onSubmit: (payload: ConnectorSetupSubmission) => Promise<void>;
}

interface SetupFormDraft {
  preset: McpConnectorPresetOption | null;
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
  revealSecret: boolean;
}

function createPresetDraft(
  catalogItem: McpConnectorCatalogItem,
  preset: McpConnectorPresetOption | null,
): SetupFormDraft {
  return {
    preset,
    name: preset?.label ?? catalogItem.name,
    url: preset?.url ?? catalogItem.defaultUrl ?? "",
    command: preset?.command ?? "npx",
    args: preset?.args?.join(" ") ?? "",
    token: "",
    oauthClientId: "",
    oauthClientSecret: "",
    oauthScopes: preset?.defaultOAuthScopes?.join(", ") ?? "",
    headers: "",
    env: {},
    revealSecret: false,
  };
}

export function ConnectorSetupForm({
  catalogItem,
  oauthCallbackUrl,
  isServerOAuthPreconfigured,
  isSubmitting,
  excludeOAuthPresets = false,
  onCancel,
  onError,
  onSubmit,
}: ConnectorSetupFormProps) {
  const visiblePresets = excludeOAuthPresets
    ? splitConnectorPresets(catalogItem).nonOAuthPresets
    : catalogItem.presets;

  const [draft, setDraft] = useState<SetupFormDraft>(() =>
    createPresetDraft(catalogItem, visiblePresets[0] ?? null),
  );

  const selectedPreset = draft.preset;
  if (!selectedPreset) return null;

  const updateField = <K extends keyof SetupFormDraft>(
    key: K,
    value: SetupFormDraft[K],
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const selectPresetOption = (preset: McpConnectorPresetOption) => {
    setDraft(createPresetDraft(catalogItem, preset));
    onError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    void onSubmit({
      catalogItem,
      preset: selectedPreset,
      name: draft.name,
      url: draft.url,
      command: draft.command,
      args: draft.args,
      token: draft.token,
      oauthClientId: draft.oauthClientId,
      oauthClientSecret: draft.oauthClientSecret,
      oauthScopes: draft.oauthScopes,
      headers: draft.headers,
      env: draft.env,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onCancel}
          aria-label="Back to connectors"
          className="mt-0.5 shrink-0 rounded-full text-gemini-text-muted hover:text-gemini-text"
        >
          <ArrowLeft className="size-4" />
        </Button>

        <McpProviderTile
          providerId={catalogItem.providerId}
          size="sm"
          className="mt-0.5"
        />

        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-medium text-gemini-text">
            Connect {catalogItem.name}
          </h4>
          <p className="text-xs leading-relaxed text-gemini-text-subtle">
            {selectedPreset.description}
          </p>
        </div>
      </div>

      {visiblePresets.length > 1 ? (
        <div className="flex flex-wrap gap-1.5">
          {visiblePresets.map((preset) => {
            const selected = selectedPreset.id === preset.id;
            return (
              <Button
                key={preset.id}
                type="button"
                variant={selected ? "secondary" : "outline"}
                size="xs"
                onClick={() => selectPresetOption(preset)}
                className={cn(
                  "rounded-full text-xs",
                  selected
                    ? "border border-gemini-accent/60 bg-gemini-surface-active text-gemini-surface-active-fg hover:bg-gemini-surface-active"
                    : "border-gemini-border bg-gemini-bg text-gemini-text-muted hover:text-gemini-text",
                )}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-2xl border border-gemini-border/75 bg-gemini-surface/40 p-4"
      >
        <ConnectorField
          label="Display name"
          value={draft.name}
          onChange={(val) => updateField("name", val)}
          placeholder={selectedPreset.label}
        />

        {selectedPreset.transport === "http" ? (
          <ConnectorField
            label="MCP Endpoint URL"
            value={draft.url}
            onChange={(val) => updateField("url", val)}
            placeholder="https://..."
            mono
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <ConnectorField
              label="Executable"
              value={draft.command}
              onChange={(val) => updateField("command", val)}
              placeholder="npx"
              mono
            />
            <ConnectorField
              label="Arguments"
              value={draft.args}
              onChange={(val) => updateField("args", val)}
              placeholder="-y mongodb-mcp-server@latest --readOnly"
              mono
              className="sm:col-span-2"
            />
          </div>
        )}

        <ConnectorAuthFields
          selectedPreset={selectedPreset}
          oauthCallbackUrl={oauthCallbackUrl}
          isServerOAuthPreconfigured={isServerOAuthPreconfigured}
          revealSecret={draft.revealSecret}
          onToggleRevealSecret={() =>
            updateField("revealSecret", !draft.revealSecret)
          }
          oauthClientId={draft.oauthClientId}
          onOAuthClientIdChange={(val) => updateField("oauthClientId", val)}
          oauthClientSecret={draft.oauthClientSecret}
          onOAuthClientSecretChange={(val) =>
            updateField("oauthClientSecret", val)
          }
          oauthScopes={draft.oauthScopes}
          onOAuthScopesChange={(val) => updateField("oauthScopes", val)}
          token={draft.token}
          onTokenChange={(val) => updateField("token", val)}
          headers={draft.headers}
          onHeadersChange={(val) => updateField("headers", val)}
          env={draft.env}
          onEnvChange={(key, val) =>
            setDraft((prev) => ({
              ...prev,
              env: { ...prev.env, [key]: val },
            }))
          }
        />

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className="w-full rounded-full text-xs text-gemini-text-muted sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={isSubmitting}
            className="w-full rounded-full bg-gemini-accent px-4 text-xs text-gemini-accent-fg hover:bg-gemini-accent/90 sm:w-auto"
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
      </form>
    </div>
  );
}
