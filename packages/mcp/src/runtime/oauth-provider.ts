import type {
  OAuthClientProvider,
  OAuthDiscoveryState,
} from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientMetadata,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import type { McpProviderId } from "@satyaki/types";
import { getPreconfiguredOAuthClientInfo } from "../core/config.js";
import { randomBytesWeb } from "../core/crypto.js";
import { McpReauthRequiredError } from "../core/errors.js";
import type {
  McpConnectionRecord,
  McpConnectionStore,
  McpSecretData,
} from "../core/types.js";
import { readSecretsFromRecord, writeSecretsToRecord } from "./store.js";

export interface PersistedOAuthProviderOptions {
  connectorId: string;
  providerId: McpProviderId;
  redirectUri: string;
  clientMetadataUrl?: string;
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
    clientMetadataUrl,
    oauthState,
    oauthScope,
    hasClientSecret = false,
    preserveStaticClientInfo = false,
    store,
    secretKey,
    onRedirect,
  } = options;

  const readState = async (): Promise<{
    rec: McpConnectionRecord;
    secrets: McpSecretData;
  }> => {
    const rec = await store.get(connectorId);
    if (!rec) {
      throw new Error(`MCP connector '${connectorId}' no longer exists.`);
    }
    return { rec, secrets: readSecretsFromRecord(rec, secretKey) };
  };

  const mutateSecrets = async (
    mutator: (current: McpSecretData) => McpSecretData,
  ): Promise<void> => {
    const { rec, secrets } = await readState();
    const nextRecord = writeSecretsToRecord(rec, mutator(secrets), secretKey);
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
    token_endpoint_auth_method: usesClientSecret ? "client_secret_post" : "none",
    ...(oauthScope ? { scope: oauthScope } : {}),
  };

  const validClientMetadataUrl = (() => {
    const trimmed = clientMetadataUrl?.trim();
    if (!trimmed) return undefined;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:" && parsed.pathname !== "/"
        ? parsed.toString()
        : undefined;
    } catch {
      return undefined;
    }
  })();

  return {
    get redirectUrl() {
      return redirectUri;
    },
    ...(validClientMetadataUrl ? { clientMetadataUrl: validClientMetadataUrl } : {}),
    get clientMetadata() {
      return clientMetadata;
    },
    state() {
      return oauthState ?? randomBytesWeb(16).toString("base64url");
    },
    async clientInformation() {
      const { secrets } = await readState();
      return secrets.oauthClientInfo?.client_id
        ? secrets.oauthClientInfo
        : getPreconfiguredOAuthClientInfo(providerId);
    },
    async saveClientInformation(clientInformation) {
      await mutateSecrets((current) => ({
        ...current,
        oauthClientInfo: clientInformation,
      }));
    },
    async tokens() {
      return (await readState()).secrets.oauthTokens;
    },
    async saveTokens(tokens: OAuthTokens) {
      await mutateSecrets((current) => ({ ...current, oauthTokens: tokens }));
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
      const { secrets } = await readState();
      if (!secrets.oauthCodeVerifier) {
        throw new Error("Missing PKCE code_verifier for OAuth completion.");
      }
      return secrets.oauthCodeVerifier;
    },
    async discoveryState() {
      return (await readState()).secrets.oauthDiscoveryState;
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
          if (!preserveStaticClientInfo) delete next.oauthClientInfo;
          delete next.oauthCodeVerifier;
          delete next.oauthDiscoveryState;
        } else if (scope === "tokens") {
          delete next.oauthTokens;
        } else if (scope === "client" && !preserveStaticClientInfo) {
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
