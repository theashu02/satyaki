"use client";

import { Check, CheckCircle2, Copy } from "lucide-react";
import { Alert, AlertDescription } from "@repo/ui/alert";
import { Button } from "@repo/ui/button";
import { Separator } from "@repo/ui/separator";
import type { McpConnectorPresetOption } from "@satyaki/types";
import { CONNECTOR_AUTH_FIELDS_STYLES } from "@/css/modals.styles";
import { useClipboardCopy } from "@/hooks";
import { ConnectorField } from "./connectorField";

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
        <div className={CONNECTOR_AUTH_FIELDS_STYLES.oauthSection}>
          <Separator className={CONNECTOR_AUTH_FIELDS_STYLES.separator} />

          {selectedPreset.oauthSetupHelp ? (
            <p className={CONNECTOR_AUTH_FIELDS_STYLES.helpText}>
              {selectedPreset.oauthSetupHelp}
            </p>
          ) : null}

          <ConnectorField
            label="Redirect URL"
            value={oauthCallbackUrl}
            readOnly
            mono
            ariaLabel="OAuth Redirect URL"
            trailing={
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => void copyText(oauthCallbackUrl)}
                aria-label="Copy OAuth Redirect URL"
                className={CONNECTOR_AUTH_FIELDS_STYLES.copyBtn}
              >
                {copiedCallback ? (
                  <Check className={CONNECTOR_AUTH_FIELDS_STYLES.copyIconDone} />
                ) : (
                  <Copy className={CONNECTOR_AUTH_FIELDS_STYLES.copyIcon} />
                )}
              </Button>
            }
          />

          {isServerOAuthPreconfigured ? (
            <Alert variant="success">
              <CheckCircle2 className={CONNECTOR_AUTH_FIELDS_STYLES.alertIcon} />
              <AlertDescription className={CONNECTOR_AUTH_FIELDS_STYLES.alertDesc}>
                Server OAuth credentials are configured. Leave blank to use them
                or enter app credentials to override.
              </AlertDescription>
            </Alert>
          ) : null}

          <div className={CONNECTOR_AUTH_FIELDS_STYLES.credentialsGrid}>
            <ConnectorField
              label="OAuth Client ID"
              value={oauthClientId}
              onChange={onOAuthClientIdChange}
              placeholder="1234567890.1234567890"
              mono
            />
            <ConnectorField
              label="OAuth Client Secret"
              value={oauthClientSecret}
              onChange={onOAuthClientSecretChange}
              placeholder="App Client Secret"
              mono
              secret
              revealed={revealSecret}
              onToggleReveal={onToggleRevealSecret}
            />
          </div>

          <ConnectorField
            label="User Scopes"
            value={oauthScopes}
            onChange={onOAuthScopesChange}
            placeholder="channels:read, channels:history, users:read"
            mono
          />
        </div>
      ) : null}

      {selectedPreset.authMode === "token" ? (
        <ConnectorField
          label="Access / API Token"
          value={token}
          onChange={onTokenChange}
          placeholder={selectedPreset.tokenPlaceholder ?? "Bearer token"}
          helpText={selectedPreset.tokenHelp}
          mono
          secret
          revealed={revealSecret}
          onToggleReveal={onToggleRevealSecret}
        />
      ) : null}

      {selectedPreset.authMode === "headers" ? (
        <ConnectorField
          label="Custom HTTP Headers (optional, one per line: Header: value)"
          value={headers}
          onChange={onHeadersChange}
          placeholder="X-API-Key: your-secret"
          mono
        />
      ) : null}

      {selectedPreset.envKeys?.map((envSpec) => (
        <ConnectorField
          key={envSpec.key}
          label={envSpec.label}
          value={env[envSpec.key] ?? ""}
          onChange={(val) => onEnvChange(envSpec.key, val)}
          placeholder={envSpec.placeholder}
          mono
          secret={Boolean(envSpec.secret)}
          revealed={revealSecret}
          onToggleReveal={onToggleRevealSecret}
        />
      ))}
    </>
  );
}
