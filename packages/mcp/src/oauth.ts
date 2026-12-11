import { randomBytes } from "node:crypto";
import {
  auth,
  type OAuthClientProvider,
  type OAuthDiscoveryState,
} from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { McpProviderId } from "@satyaki/types";
import { findPresetOption } from "./catalog.js";
import {
  readSecretsFromRecord,
  writeSecretsToRecord,
  type McpConnectionRecord,
  type McpConnectionStore,
  type McpSecretData,
} from "./store.js";

const DEFAULT_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_OAUTH_STATES = 128;

export class McpReauthRequiredError extends Error {
  constructor(message = "MCP connector requires OAuth authorization.") {
    super(message);
    this.name = "McpReauthRequiredError";
  }
}

export interface PendingOAuthState {
  state: string;
  connectorId: string;
  redirectUri: string;
  createdAt: number;
}

export function getPreconfiguredOAuthClientInfo(
  providerId: McpProviderId,
): OAuthClientInformationMixed | undefined {
  const upper = providerId.toUpperCase();
  const clientId = process.env[`MCP_${upper}_OAUTH_CLIENT_ID`]?.trim();
  if (!clientId) {
    return undefined;
  }
  const clientSecret = process.env[`MCP_${upper}_OAUTH_CLIENT_SECRET`]?.trim();
  return {
    client_id: clientId,
    ...(clientSecret ? { client_secret: clientSecret } : {}),
  };
}

export function normalizeOAuthScopeString(
  raw?: string | readonly string[],
): string | undefined {
  if (!raw) return undefined;
  const parts: string[] =
    typeof raw === "string"
      ? raw.split(/[,\s]+/)
      : raw.flatMap((entry) => entry.split(/[,\s]+/));
  const cleaned = Array.from(
    new Set(parts.map((part) => part.trim()).filter(Boolean)),
  );
  return cleaned.length > 0 ? cleaned.join(" ") : undefined;
}

function isSlackOAuthTokenUrl(input: string | URL): boolean {
  try {
    const parsed = typeof input === "string" ? new URL(input) : input;
    return (
      parsed.hostname === "slack.com" &&
      (parsed.pathname === "/api/oauth.v2.user.access" ||
        parsed.pathname === "/api/oauth.v2.access")
    );
  } catch {
    return false;
  }
}

function mapSlackOAuthError(slackError: string): {
  error: string;
  error_description: string;
} {
  switch (slackError) {
    case "bad_redirect_uri":
    case "oauth_authorization_url_mismatch":
      return {
        error: "invalid_request",
        error_description:
          "Slack rejected the redirect_uri. Add the exact Redirect URL from connector setup to your Slack App under OAuth & Permissions -> Redirect URLs.",
      };
    case "invalid_client_id":
    case "bad_client_secret":
    case "invalid_client":
      return {
        error: "invalid_client",
        error_description:
          "Invalid Slack OAuth Client ID or Client Secret. Verify your credentials in Slack App -> Basic Information.",
      };
    case "invalid_code":
    case "code_already_used":
      return {
        error: "invalid_grant",
        error_description:
          "Slack authorization code is invalid or expired. Please try authorizing again.",
      };
    case "invalid_scope":
    case "missing_scope":
      return {
        error: "invalid_scope",
        error_description:
          "One or more requested Slack scopes are not enabled on your Slack App. Update your User Token Scopes or adjust the scopes field.",
      };
    default:
      return {
        error: "invalid_grant",
        error_description: `Slack OAuth token exchange failed (${slackError}).`,
      };
  }
}

/**
 * Wraps fetch to normalize Slack's OAuth 2.1 token endpoint (`oauth.v2.user.access`),
 * which returns HTTP 200 with `{ ok: false, error }` on failures and may nest user
 * token fields inside `authed_user`.
 */
export function createSlackCompatibleOAuthFetch(
  baseFetch?: FetchLike,
): FetchLike {
  const underlying: FetchLike =
    baseFetch ?? ((input, init) => fetch(input, init));

  return async (input, init) => {
    const response = await underlying(input, init);
    if (!isSlackOAuthTokenUrl(input)) {
      return response;
    }

    const text = await response.text();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return new Response(text, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    }

    if (parsed.ok === false) {
      const code =
        typeof parsed.error === "string" ? parsed.error : "unknown_error";
      const mapped = mapSlackOAuthError(code);
      return new Response(JSON.stringify(mapped), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (parsed.ok === true) {
      const authedUser =
        parsed.authed_user && typeof parsed.authed_user === "object"
          ? (parsed.authed_user as Record<string, unknown>)
          : undefined;
      const accessToken =
        typeof parsed.access_token === "string" && parsed.access_token
          ? parsed.access_token
          : typeof authedUser?.access_token === "string"
            ? authedUser.access_token
            : undefined;

      if (accessToken) {
        const refreshToken =
          typeof parsed.refresh_token === "string"
            ? parsed.refresh_token
            : typeof authedUser?.refresh_token === "string"
              ? authedUser.refresh_token
              : undefined;
        const expiresIn =
          typeof parsed.expires_in === "number"
            ? parsed.expires_in
            : typeof authedUser?.expires_in === "number"
              ? authedUser.expires_in
              : undefined;
        const rawScope =
          typeof parsed.scope === "string"
            ? parsed.scope
            : typeof authedUser?.scope === "string"
              ? authedUser.scope
              : undefined;
        const normalizedScope = normalizeOAuthScopeString(rawScope);

        const normalizedPayload: Record<string, unknown> = {
          access_token: accessToken,
          token_type: "Bearer",
          ...(refreshToken ? { refresh_token: refreshToken } : {}),
          ...(expiresIn !== undefined ? { expires_in: expiresIn } : {}),
          ...(normalizedScope ? { scope: normalizedScope } : {}),
        };

        return new Response(JSON.stringify(normalizedPayload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    return new Response(text, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  };
}

/**
 * Bounded, TTL-cleaned store for in-flight OAuth PKCE authorization states.
 */
export class OAuthPendingStateRegistry {
  private readonly states = new Map<string, PendingOAuthState>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options?: { ttlMs?: number; maxEntries?: number }) {
    this.ttlMs = options?.ttlMs ?? DEFAULT_OAUTH_STATE_TTL_MS;
    this.maxEntries = options?.maxEntries ?? MAX_PENDING_OAUTH_STATES;
  }

  private ensureTimer(): void {
    if (this.sweepTimer || this.states.size === 0) {
      return;
    }
    this.sweepTimer = setInterval(() => {
      this.sweepExpired();
    }, Math.min(this.ttlMs, 60_000));
    this.sweepTimer.unref?.();
  }

  private maybeStopTimer(): void {
    if (this.states.size === 0 && this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  create(connectorId: string, redirectUri: string): PendingOAuthState {
    this.sweepExpired();

    while (this.states.size >= this.maxEntries) {
      const oldestKey = this.states.keys().next().value;
      if (!oldestKey) break;
      this.states.delete(oldestKey);
    }

    const state = randomBytes(24).toString("base64url");
    const entry: PendingOAuthState = {
      state,
      connectorId,
      redirectUri,
      createdAt: Date.now(),
    };
    this.states.set(state, entry);
    this.ensureTimer();
    return entry;
  }

  consume(state: string): PendingOAuthState | null {
    this.sweepExpired();
    const entry = this.states.get(state);
    if (!entry) {
      return null;
    }
    this.states.delete(state);
    this.maybeStopTimer();
    return entry;
  }

  sweepExpired(now = Date.now()): void {
    for (const [key, value] of this.states.entries()) {
      if (now - value.createdAt > this.ttlMs) {
        this.states.delete(key);
      }
    }
    this.maybeStopTimer();
  }

  dispose(): void {
    this.states.clear();
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  get size(): number {
    return this.states.size;
  }
}

export interface PersistedOAuthProviderOptions {
  connectorId: string;
  providerId: McpProviderId;
  redirectUri: string;
  oauthState?: string;
  oauthScope?: string;
  hasClientSecret?: boolean;
  preserveStaticClientInfo?: boolean;
  store: McpConnectionStore;
  secretKey?: string;
  onRedirect?: (url: URL) => void;
}

/**
 * Adapts @modelcontextprotocol/sdk's OAuthClientProvider to our encrypted store.
 */
export function createPersistedOAuthProvider(
  options: PersistedOAuthProviderOptions,
): OAuthClientProvider {
  const {
    connectorId,
    providerId,
    redirectUri,
    oauthState,
    oauthScope,
    hasClientSecret = false,
    preserveStaticClientInfo = false,
    store,
    secretKey,
    onRedirect,
  } = options;

  const readRecord = async (): Promise<McpConnectionRecord> => {
    const rec = await store.get(connectorId);
    if (!rec) {
      throw new Error(`MCP connector '${connectorId}' no longer exists.`);
    }
    return rec;
  };

  const mutateSecrets = async (
    mutator: (current: McpSecretData, record: McpConnectionRecord) => McpSecretData,
  ): Promise<void> => {
    const rec = await readRecord();
    const current = readSecretsFromRecord(rec, secretKey);
    const updatedSecrets = mutator(current, rec);
    const nextRecord = writeSecretsToRecord(rec, updatedSecrets, secretKey);
    await store.upsert(nextRecord);
  };

  const usesClientSecret =
    hasClientSecret ||
    Boolean(getPreconfiguredOAuthClientInfo(providerId)?.client_secret);

  const clientMetadata: OAuthClientMetadata = {
    client_name: "Satyaki AI",
    redirect_uris: [redirectUri],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: usesClientSecret
      ? "client_secret_post"
      : "none",
    ...(oauthScope ? { scope: oauthScope } : {}),
  };

  return {
    get redirectUrl() {
      return redirectUri;
    },
    get clientMetadata() {
      return clientMetadata;
    },
    state() {
      return oauthState ?? randomBytes(16).toString("base64url");
    },
    async clientInformation() {
      const rec = await readRecord();
      const secrets = readSecretsFromRecord(rec, secretKey);
      if (secrets.oauthClientInfo?.client_id) {
        return secrets.oauthClientInfo;
      }
      return getPreconfiguredOAuthClientInfo(providerId);
    },
    async saveClientInformation(clientInformation) {
      await mutateSecrets((current) => ({
        ...current,
        oauthClientInfo: clientInformation,
      }));
    },
    async tokens() {
      const rec = await readRecord();
      const secrets = readSecretsFromRecord(rec, secretKey);
      return secrets.oauthTokens;
    },
    async saveTokens(tokens: OAuthTokens) {
      await mutateSecrets((current) => ({
        ...current,
        oauthTokens: tokens,
      }));
    },
    redirectToAuthorization(authorizationUrl: URL) {
      if (onRedirect) {
        onRedirect(authorizationUrl);
        return;
      }
      throw new McpReauthRequiredError(
        "OAuth token expired or missing; re-authorize this connector in Settings.",
      );
    },
    async saveCodeVerifier(codeVerifier: string) {
      await mutateSecrets((current) => ({
        ...current,
        oauthCodeVerifier: codeVerifier,
      }));
    },
    async codeVerifier() {
      const rec = await readRecord();
      const secrets = readSecretsFromRecord(rec, secretKey);
      if (!secrets.oauthCodeVerifier) {
        throw new Error("Missing PKCE code_verifier for OAuth completion.");
      }
      return secrets.oauthCodeVerifier;
    },
    async discoveryState() {
      const rec = await readRecord();
      const secrets = readSecretsFromRecord(rec, secretKey);
      return secrets.oauthDiscoveryState;
    },
    async saveDiscoveryState(state: OAuthDiscoveryState) {
      await mutateSecrets((current) => ({
        ...current,
        oauthDiscoveryState: state,
      }));
    },
    async invalidateCredentials(scope) {
      await mutateSecrets((current) => {
        const next = { ...current };
        if (scope === "all") {
          delete next.oauthTokens;
          if (!preserveStaticClientInfo) {
            delete next.oauthClientInfo;
          }
          delete next.oauthCodeVerifier;
          delete next.oauthDiscoveryState;
        } else if (scope === "tokens") {
          delete next.oauthTokens;
        } else if (scope === "client") {
          if (!preserveStaticClientInfo) {
            delete next.oauthClientInfo;
          }
        } else if (scope === "verifier") {
          delete next.oauthCodeVerifier;
        } else if (scope === "discovery") {
          delete next.oauthDiscoveryState;
        }
        return next;
      });
    },
  };
}

function resolveConnectorOAuthScope(record: McpConnectionRecord): string | undefined {
  const fromRecord = normalizeOAuthScopeString(record.oauthScopes);
  if (fromRecord) return fromRecord;
  const preset = findPresetOption(record.providerId, record.presetId);
  return normalizeOAuthScopeString(preset?.defaultOAuthScopes);
}

export async function beginOAuthAuthorization(params: {
  record: McpConnectionRecord;
  redirectUri: string;
  store: McpConnectionStore;
  stateRegistry: OAuthPendingStateRegistry;
  secretKey?: string;
  fetchFn?: FetchLike;
}): Promise<
  | { status: "authorized" }
  | { status: "redirect"; authorizationUrl: string; state: string; callbackOrigin: string }
> {
  const { record, redirectUri, store, stateRegistry, secretKey, fetchFn } = params;
  if (!record.url) {
    throw new Error("OAuth requires an HTTP MCP server URL.");
  }

  const existingSecrets = readSecretsFromRecord(record, secretKey);
  const hasStoredClientSecret = Boolean(
    existingSecrets.oauthClientInfo &&
      "client_secret" in existingSecrets.oauthClientInfo &&
      existingSecrets.oauthClientInfo.client_secret,
  );
  const preset = findPresetOption(record.providerId, record.presetId);
  const oauthScope = resolveConnectorOAuthScope(record);
  const preserveStaticClientInfo =
    hasStoredClientSecret || Boolean(preset?.requiresOAuthClientCredentials);

  const pending = stateRegistry.create(record.id, redirectUri);
  let capturedUrl: URL | null = null;

  const provider = createPersistedOAuthProvider({
    connectorId: record.id,
    providerId: record.providerId,
    redirectUri,
    oauthState: pending.state,
    oauthScope,
    hasClientSecret: hasStoredClientSecret,
    preserveStaticClientInfo,
    store,
    secretKey,
    onRedirect(url) {
      capturedUrl = url;
    },
  });

  const compatFetch = createSlackCompatibleOAuthFetch(fetchFn);

  let result: "AUTHORIZED" | "REDIRECT";
  try {
    result = await auth(provider, {
      serverUrl: record.url,
      ...(oauthScope ? { scope: oauthScope } : {}),
      fetchFn: compatFetch,
    });
  } catch (error) {
    stateRegistry.consume(pending.state);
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
    stateRegistry.consume(pending.state);
    return { status: "authorized" };
  }

  if (!capturedUrl) {
    stateRegistry.consume(pending.state);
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
  stateRegistry: OAuthPendingStateRegistry;
  secretKey?: string;
  fetchFn?: FetchLike;
}): Promise<McpConnectionRecord> {
  const { state, code, store, stateRegistry, secretKey, fetchFn } = params;
  const pending = stateRegistry.consume(state);
  if (!pending) {
    throw new Error("Invalid or expired OAuth state parameter.");
  }

  const record = await store.get(pending.connectorId);
  if (!record || !record.url) {
    throw new Error("Target MCP connector no longer exists.");
  }

  const existingSecrets = readSecretsFromRecord(record, secretKey);
  const hasStoredClientSecret = Boolean(
    existingSecrets.oauthClientInfo &&
      "client_secret" in existingSecrets.oauthClientInfo &&
      existingSecrets.oauthClientInfo.client_secret,
  );
  const preset = findPresetOption(record.providerId, record.presetId);
  const oauthScope = resolveConnectorOAuthScope(record);
  const preserveStaticClientInfo =
    hasStoredClientSecret || Boolean(preset?.requiresOAuthClientCredentials);

  const provider = createPersistedOAuthProvider({
    connectorId: record.id,
    providerId: record.providerId,
    redirectUri: pending.redirectUri,
    oauthScope,
    hasClientSecret: hasStoredClientSecret,
    preserveStaticClientInfo,
    store,
    secretKey,
  });

  const compatFetch = createSlackCompatibleOAuthFetch(fetchFn);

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

  // Clear one-time code verifier after successful token exchange.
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
