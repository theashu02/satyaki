import { getOAuthClientSecret } from "../core/errors.js";
import { normalizeOAuthScopeString } from "../core/http.js";
import { assertSafeMcpUrl, assertSafeStdioSpec } from "../core/security.js";
import type {
  CreateConnectorInput,
  McpConnectionRecord,
  McpSecretData,
  UpdateConnectorInput,
} from "../core/types.js";
import {
  findPresetOption,
  getCatalogItem,
  type RegisteredIntegrationsSnapshot,
} from "../registry.js";
import { toConnectorSlug } from "./naming.js";
import { readSecretsFromRecord, writeSecretsToRecord } from "./store.js";

export function buildNewConnectorRecord(
  input: CreateConnectorInput,
  secretKey?: string,
  registry?: RegisteredIntegrationsSnapshot,
): McpConnectionRecord {
  const catalogItem = getCatalogItem(input.providerId, registry);
  const preset = findPresetOption(input.providerId, input.presetId, registry);
  const transport =
    input.transport ?? preset?.transport ?? catalogItem.defaultTransport;
  const authMode =
    input.authMode ?? preset?.authMode ?? catalogItem.supportedAuthModes[0] ?? "token";

  const name = input.name?.trim() || preset?.label || catalogItem.name;
  const id = `mcp_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const slug = toConnectorSlug(`${input.providerId}-${name}-${id.slice(-4)}`);

  let validatedUrl: string | undefined;
  let validatedCommand: string | undefined;
  let validatedArgs: string[] | undefined;

  if (transport === "http") {
    const rawUrl = input.url?.trim() || preset?.url || catalogItem.defaultUrl;
    if (!rawUrl) {
      throw new Error("HTTP MCP connector requires a server URL.");
    }
    validatedUrl = assertSafeMcpUrl(rawUrl).toString();
  } else {
    const command = input.command?.trim() || preset?.command;
    const args = input.args ?? preset?.args ?? [];
    if (!command) {
      throw new Error("Stdio MCP connector requires a command.");
    }
    const checked = assertSafeStdioSpec(command, args);
    validatedCommand = checked.command;
    validatedArgs = checked.args;
  }

  const normalizedScopes = normalizeOAuthScopeString(input.oauthScopes);
  const now = new Date().toISOString();
  const baseRecord: McpConnectionRecord = {
    id,
    providerId: input.providerId,
    presetId: preset?.id,
    name,
    slug,
    transport,
    authMode,
    url: validatedUrl,
    command: validatedCommand,
    args: validatedArgs,
    ...(normalizedScopes ? { oauthScopes: normalizedScopes } : {}),
    hasCredentials: false,
    enabled: input.enabled ?? true,
    status: authMode === "oauth" ? "requires_auth" : "disconnected",
    tools: [],
    toolCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const trimmedClientId = input.oauthClientId?.trim();
  const trimmedClientSecret = input.oauthClientSecret?.trim();
  const secrets: McpSecretData = {
    ...(input.bearerToken?.trim()
      ? { bearerToken: input.bearerToken.trim() }
      : {}),
    ...(trimmedClientId
      ? {
          oauthClientInfo: {
            client_id: trimmedClientId,
            ...(trimmedClientSecret ? { client_secret: trimmedClientSecret } : {}),
          },
        }
      : {}),
    ...(input.headers && Object.keys(input.headers).length > 0
      ? { headers: input.headers }
      : {}),
    ...(input.env && Object.keys(input.env).length > 0 ? { env: input.env } : {}),
  };

  return writeSecretsToRecord(baseRecord, secrets, secretKey);
}

export function buildPatchedConnectorRecord(
  existing: McpConnectionRecord,
  patch: UpdateConnectorInput,
  secretKey?: string,
): McpConnectionRecord {
  let nextUrl = existing.url;
  if (patch.url !== undefined) {
    nextUrl = patch.url.trim()
      ? assertSafeMcpUrl(patch.url.trim()).toString()
      : undefined;
  }

  let nextCommand = existing.command;
  let nextArgs = existing.args;
  if (patch.command !== undefined || patch.args !== undefined) {
    const cmd = patch.command?.trim() ?? existing.command ?? "";
    const args = patch.args ?? existing.args ?? [];
    if (existing.transport === "stdio") {
      const checked = assertSafeStdioSpec(cmd, args);
      nextCommand = checked.command;
      nextArgs = checked.args;
    }
  }

  const nextSecrets: McpSecretData = {
    ...readSecretsFromRecord(existing, secretKey),
  };

  if (patch.bearerToken !== undefined) {
    const trimmed = patch.bearerToken.trim();
    if (trimmed) nextSecrets.bearerToken = trimmed;
    else delete nextSecrets.bearerToken;
  }

  if (patch.oauthClientId !== undefined || patch.oauthClientSecret !== undefined) {
    const nextClientId =
      patch.oauthClientId !== undefined
        ? patch.oauthClientId.trim()
        : nextSecrets.oauthClientInfo?.client_id ?? "";
    const nextClientSecret =
      patch.oauthClientSecret !== undefined
        ? patch.oauthClientSecret.trim()
        : getOAuthClientSecret(nextSecrets);

    if (nextClientId) {
      nextSecrets.oauthClientInfo = {
        client_id: nextClientId,
        ...(nextClientSecret ? { client_secret: nextClientSecret } : {}),
      };
    } else {
      delete nextSecrets.oauthClientInfo;
    }
    delete nextSecrets.oauthTokens;
    delete nextSecrets.oauthCodeVerifier;
    delete nextSecrets.oauthDiscoveryState;
  }

  if (patch.headers !== undefined) nextSecrets.headers = patch.headers;
  if (patch.env !== undefined) nextSecrets.env = patch.env;

  const updatedScopes =
    patch.oauthScopes !== undefined
      ? normalizeOAuthScopeString(patch.oauthScopes)
      : existing.oauthScopes;

  const updatedRecord: McpConnectionRecord = {
    ...existing,
    ...(patch.name !== undefined && patch.name.trim()
      ? { name: patch.name.trim() }
      : {}),
    ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
    ...(patch.authMode !== undefined ? { authMode: patch.authMode } : {}),
    url: nextUrl,
    command: nextCommand,
    args: nextArgs,
    oauthScopes: updatedScopes,
    updatedAt: new Date().toISOString(),
  };

  return writeSecretsToRecord(updatedRecord, nextSecrets, secretKey);
}
