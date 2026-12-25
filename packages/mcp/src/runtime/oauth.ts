import { auth } from "@modelcontextprotocol/sdk/client/auth.js";
import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import { getOAuthClientMetadataUrl } from "../core/config.js";
import { getOAuthClientSecret } from "../core/errors.js";
import { normalizeOAuthScopeString, resolveFetchLike } from "../core/http.js";
import type {
  McpConnectionRecord,
  McpConnectionStore,
  McpSecretData,
} from "../core/types.js";
import {
  findPresetOption,
  getOAuthFetchAdapter,
  type RegisteredIntegrationsSnapshot,
} from "../registry.js";
import { createPersistedOAuthProvider } from "./oauth-provider.js";
import type { OAuthPendingStateStore } from "./oauth-state.js";
import { readSecretsFromRecord, writeSecretsToRecord } from "./store.js";

function resolveConnectorOAuthScope(
  record: McpConnectionRecord,
  registry?: RegisteredIntegrationsSnapshot,
): string | undefined {
  const fromRecord = normalizeOAuthScopeString(record.oauthScopes);
  if (fromRecord) return fromRecord;
  const preset = findPresetOption(record.providerId, record.presetId, registry);
  return normalizeOAuthScopeString(preset?.defaultOAuthScopes);
}

/**
 * Shared OAuth runtime builder reused by startOAuth, completeOAuth, and pool refreshes.
 */
export function createConnectorOAuthRuntime(params: {
  record: McpConnectionRecord;
  secrets?: McpSecretData;
  redirectUri: string;
  clientMetadataUrl?: string;
  store: McpConnectionStore;
  secretKey?: string;
  oauthState?: string;
  fetchFn?: FetchLike;
  onRedirect?: (url: URL) => void;
  registry?: RegisteredIntegrationsSnapshot;
}) {
  const {
    record,
    redirectUri,
    clientMetadataUrl = getOAuthClientMetadataUrl(),
    store,
    secretKey,
    oauthState,
    fetchFn,
    onRedirect,
    registry,
  } = params;
  const existingSecrets = params.secrets ?? readSecretsFromRecord(record, secretKey);
  const hasStoredClientSecret = Boolean(getOAuthClientSecret(existingSecrets));
  const preset = findPresetOption(record.providerId, record.presetId, registry);
  const oauthScope = resolveConnectorOAuthScope(record, registry);
  const preserveStaticClientInfo =
    hasStoredClientSecret || Boolean(preset?.requiresOAuthClientCredentials);

  const provider = createPersistedOAuthProvider({
    connectorId: record.id,
    providerId: record.providerId,
    redirectUri,
    clientMetadataUrl,
    oauthState,
    oauthScope,
    hasClientSecret: hasStoredClientSecret,
    preserveStaticClientInfo,
    store,
    secretKey,
    onRedirect,
  });

  const adapter = getOAuthFetchAdapter(record.providerId, registry);
  const resolvedFetch = resolveFetchLike(fetchFn);
  const compatFetch = adapter ? adapter(resolvedFetch) : resolvedFetch;

  return { provider, oauthScope, compatFetch };
}

export async function beginOAuthAuthorization(params: {
  record: McpConnectionRecord;
  redirectUri: string;
  clientMetadataUrl?: string;
  store: McpConnectionStore;
  stateRegistry: OAuthPendingStateStore;
  secretKey?: string;
  fetchFn?: FetchLike;
  registry?: RegisteredIntegrationsSnapshot;
}): Promise<
  | { status: "authorized" }
  | { status: "redirect"; authorizationUrl: string; state: string; callbackOrigin: string }
> {
  const {
    record,
    redirectUri,
    clientMetadataUrl,
    store,
    stateRegistry,
    secretKey,
    fetchFn,
    registry,
  } = params;
  if (!record.url) {
    throw new Error("OAuth requires an HTTP MCP server URL.");
  }

  const pending = await stateRegistry.create(record.id, redirectUri);
  let capturedUrl: URL | null = null;

  const { provider, oauthScope, compatFetch } = createConnectorOAuthRuntime({
    record,
    redirectUri,
    clientMetadataUrl,
    store,
    secretKey,
    oauthState: pending.state,
    fetchFn,
    registry,
    onRedirect(url) {
      capturedUrl = url;
    },
  });

  let result: "AUTHORIZED" | "REDIRECT";
  try {
    result = await auth(provider, {
      serverUrl: record.url,
      ...(oauthScope ? { scope: oauthScope } : {}),
      fetchFn: compatFetch,
    });
  } catch (error) {
    await stateRegistry.consume(pending.state);
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes("does not support dynamic client registration")
    ) {
      const upper = record.providerId.toUpperCase();
      throw new Error(
        `${record.name} does not support automatic OAuth registration. Enter your OAuth Client ID and Client Secret in connector setup (or configure MCP_${upper}_OAUTH_CLIENT_ID / MCP_${upper}_OAUTH_CLIENT_SECRET).`,
        { cause: error },
      );
    }
    throw error;
  }

  if (result === "AUTHORIZED") {
    await stateRegistry.consume(pending.state);
    return { status: "authorized" };
  }

  if (!capturedUrl) {
    await stateRegistry.consume(pending.state);
    throw new Error("MCP OAuth flow did not produce an authorization URL.");
  }

  return {
    status: "redirect",
    authorizationUrl: (capturedUrl as URL).toString(),
    state: pending.state,
    callbackOrigin: new URL(redirectUri).origin,
  };
}

export async function finishOAuthAuthorization(params: {
  state: string;
  code: string;
  store: McpConnectionStore;
  stateRegistry: OAuthPendingStateStore;
  secretKey?: string;
  fetchFn?: FetchLike;
  registry?: RegisteredIntegrationsSnapshot;
}): Promise<McpConnectionRecord> {
  const { state, code, store, stateRegistry, secretKey, fetchFn, registry } = params;
  const pending = await stateRegistry.consume(state);
  if (!pending) {
    throw new Error("Invalid or expired OAuth state parameter.");
  }

  const record = await store.get(pending.connectorId);
  if (!record || !record.url) {
    throw new Error("Target MCP connector no longer exists.");
  }

  const { provider, oauthScope, compatFetch } = createConnectorOAuthRuntime({
    record,
    redirectUri: pending.redirectUri,
    store,
    secretKey,
    fetchFn,
    registry,
  });

  const authResult = await auth(provider, {
    serverUrl: record.url,
    authorizationCode: code,
    ...(oauthScope ? { scope: oauthScope } : {}),
    fetchFn: compatFetch,
  });

  if (authResult !== "AUTHORIZED") {
    throw new Error("OAuth code exchange did not complete authorization.");
  }

  const refreshed = await store.get(record.id);
  if (!refreshed) {
    throw new Error("MCP connector disappeared after OAuth exchange.");
  }

  const secrets = readSecretsFromRecord(refreshed, secretKey);
  if (secrets.oauthCodeVerifier) {
    const cleanedSecrets = { ...secrets };
    delete cleanedSecrets.oauthCodeVerifier;
    const saved = writeSecretsToRecord(refreshed, cleanedSecrets, secretKey);
    return store.upsert({
      ...saved,
      status: "connected",
      lastError: undefined,
    });
  }

  return refreshed;
}
