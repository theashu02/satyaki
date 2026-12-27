"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import type { McpConnectorCatalogItem, McpConnectorPresetOption } from "@satyaki/types";
import { CONNECTOR_SETUP_FORM_STYLES } from "@/css/modals.styles";
import { splitConnectorPresets } from "@/lib/mcp/connectorViews";
import { McpProviderTile } from "../../shared/mcpProviderIcon";
import { ConnectorAuthFields, ENV_FIELD_PREFIX } from "./connectorAuthFields";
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
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(
    visiblePresets[0]?.id ?? null,
  );
  const selectedPreset =
    visiblePresets.find((preset) => preset.id === selectedPresetId) ?? visiblePresets[0] ?? null;

  if (!selectedPreset) return null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    const formData = new FormData(event.currentTarget);
    const read = (key: string) => String(formData.get(key) ?? "");
    const env: Record<string, string> = {};
    for (const spec of selectedPreset.envKeys ?? []) {
      env[spec.key] = read(`${ENV_FIELD_PREFIX}${spec.key}`);
    }

    void onSubmit({
      catalogItem,
      preset: selectedPreset,
      name: read("name"),
      url: read("url"),
      command: read("command"),
      args: read("args"),
      token: read("token"),
      oauthClientId: read("oauthClientId"),
      oauthClientSecret: read("oauthClientSecret"),
      oauthScopes: read("oauthScopes"),
      headers: read("headers"),
      env,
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
                onClick={() => {
                  setSelectedPresetId(preset.id);
                  onError(null);
                }}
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

      <form
        key={selectedPreset.id}
        onSubmit={handleSubmit}
        className={CONNECTOR_SETUP_FORM_STYLES.form}
      >
        <ConnectorField
          label="Display name"
          name="name"
          defaultValue={selectedPreset.label}
          placeholder={selectedPreset.label}
        />

        {selectedPreset.transport === "http" ? (
          <ConnectorField
            label="MCP Endpoint URL"
            name="url"
            defaultValue={selectedPreset.url ?? catalogItem.defaultUrl ?? ""}
            placeholder="https://..."
            mono
          />
        ) : (
          <div className={CONNECTOR_SETUP_FORM_STYLES.stdioGrid}>
            <ConnectorField
              label="Executable"
              name="command"
              defaultValue={selectedPreset.command ?? "npx"}
              placeholder="npx"
              mono
            />
            <ConnectorField
              label="Arguments"
              name="args"
              defaultValue={selectedPreset.args?.join(" ") ?? ""}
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
