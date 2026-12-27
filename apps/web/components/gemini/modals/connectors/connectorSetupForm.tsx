"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type { McpConnectorCatalogItem, McpConnectorPresetOption } from "@satyaki/types";
import { CONNECTOR_SETUP_FORM_STYLES } from "@/css/modals.styles";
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

  const updateField = <K extends keyof SetupFormDraft>(key: K, value: SetupFormDraft[K]) => {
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
    <div className={CONNECTOR_SETUP_FORM_STYLES.root}>
      <div className={CONNECTOR_SETUP_FORM_STYLES.header}>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onCancel}
          aria-label="Back to connectors"
          className={CONNECTOR_SETUP_FORM_STYLES.backBtn}
        >
          <ArrowLeft className={CONNECTOR_SETUP_FORM_STYLES.backIcon} />
        </Button>

        <McpProviderTile
          providerId={catalogItem.providerId}
          size="sm"
          className={CONNECTOR_SETUP_FORM_STYLES.tile}
        />

        <div className={CONNECTOR_SETUP_FORM_STYLES.titleWrap}>
          <h4 className={CONNECTOR_SETUP_FORM_STYLES.title}>Connect {catalogItem.name}</h4>
          <p className={CONNECTOR_SETUP_FORM_STYLES.description}>{selectedPreset.description}</p>
        </div>
      </div>

      {visiblePresets.length > 1 ? (
        <div className={CONNECTOR_SETUP_FORM_STYLES.presetList}>
          {visiblePresets.map((preset) => {
            const selected = selectedPreset.id === preset.id;
            return (
              <Button
                key={preset.id}
                variant={selected ? "secondary" : "outline"}
                size="xs"
                onClick={() => selectPresetOption(preset)}
                className={cn(
                  CONNECTOR_SETUP_FORM_STYLES.presetBtn,
                  selected
                    ? CONNECTOR_SETUP_FORM_STYLES.presetBtnSelected
                    : CONNECTOR_SETUP_FORM_STYLES.presetBtnIdle,
                )}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className={CONNECTOR_SETUP_FORM_STYLES.form}>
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
          <div className={CONNECTOR_SETUP_FORM_STYLES.stdioGrid}>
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
              className={CONNECTOR_SETUP_FORM_STYLES.argsField}
            />
          </div>
        )}

        <ConnectorAuthFields
          selectedPreset={selectedPreset}
          oauthCallbackUrl={oauthCallbackUrl}
          isServerOAuthPreconfigured={isServerOAuthPreconfigured}
          revealSecret={draft.revealSecret}
          onToggleRevealSecret={() => updateField("revealSecret", !draft.revealSecret)}
          oauthClientId={draft.oauthClientId}
          onOAuthClientIdChange={(val) => updateField("oauthClientId", val)}
          oauthClientSecret={draft.oauthClientSecret}
          onOAuthClientSecretChange={(val) => updateField("oauthClientSecret", val)}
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

        <div className={CONNECTOR_SETUP_FORM_STYLES.footer}>
          <Button
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className={CONNECTOR_SETUP_FORM_STYLES.cancelBtn}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={isSubmitting}
            className={CONNECTOR_SETUP_FORM_STYLES.submitBtn}
          >
            {isSubmitting ? (
              <Loader2 className={CONNECTOR_SETUP_FORM_STYLES.submitSpinner} />
            ) : (
              <CheckCircle2 className={CONNECTOR_SETUP_FORM_STYLES.submitIcon} />
            )}
            <span>
              {selectedPreset.authMode === "oauth" ? "Save & Authorize" : "Save & Connect"}
            </span>
          </Button>
        </div>
      </form>
    </div>
  );
}
