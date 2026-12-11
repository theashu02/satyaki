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

  const clientMetadata: OAuthClientMetadata = {
    client_name: "Satyaki AI",
    redirect_uris: [redirectUri],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: getPreconfiguredOAuthClientInfo(providerId)?.client_secret
      ? "client_secret_post"
      : "none",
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
      const preconfigured = getPreconfiguredOAuthClientInfo(providerId);
      if (preconfigured) {
        return preconfigured;
      }
      const rec = await readRecord();
      const secrets = readSecretsFromRecord(rec, secretKey);
      return secrets.oauthClientInfo;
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
          delete next.oauthClientInfo;
          delete next.oauthCodeVerifier;
          delete next.oauthDiscoveryState;
        } else if (scope === "tokens") {
          delete next.oauthTokens;
        } else if (scope === "client") {
          delete next.oauthClientInfo;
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

export async function beginOAuthAuthorization(params: {
  record: McpConnectionRecord;
  redirectUri: string;
  store: McpConnectionStore;
  stateRegistry: OAuthPendingStateRegistry;
  secretKey?: string;
  fetchFn?: FetchLike;
}): Promise<{ status: "authorized" } | { status: "redirect"; authorizationUrl: string; state: string }> {
  const { record, redirectUri, store, stateRegistry, secretKey, fetchFn } = params;
  if (!record.url) {
    throw new Error("OAuth requires an HTTP MCP server URL.");
  }

  const pending = stateRegistry.create(record.id, redirectUri);
  let capturedUrl: URL | null = null;

  const provider = createPersistedOAuthProvider({
    connectorId: record.id,
    providerId: record.providerId,
    redirectUri,
    oauthState: pending.state,
    store,
    secretKey,
    onRedirect(url) {
      capturedUrl = url;
    },
  });

  const result = await auth(provider, {
    serverUrl: record.url,
    fetchFn,
  });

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

  const provider = createPersistedOAuthProvider({
    connectorId: record.id,
    providerId: record.providerId,
    redirectUri: pending.redirectUri,
    store,
    secretKey,
  });

  const authResult = await auth(provider, {
    serverUrl: record.url,
    authorizationCode: code,
    fetchFn,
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
