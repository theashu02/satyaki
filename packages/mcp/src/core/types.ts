import type { OAuthDiscoveryState } from "@modelcontextprotocol/sdk/client/auth.js";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type {
  OAuthClientInformationMixed,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import type {
  FetchLike,
  Transport,
} from "@modelcontextprotocol/sdk/shared/transport.js";
import type {
  McpAuthMode,
  McpConnectionPublic,
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
  McpProviderId,
  McpTransportKind,
} from "@satyaki/types";
import type { Tool } from "ai";

export interface McpEncryptedPayload {
  v: 1;
  iv: string;
  tag: string;
  ciphertext: string;
}

export interface McpSecretData {
  bearerToken?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
  oauthTokens?: OAuthTokens;
  oauthClientInfo?: OAuthClientInformationMixed;
  oauthCodeVerifier?: string;
  oauthDiscoveryState?: OAuthDiscoveryState;
}

export interface McpConnectionRecord extends McpConnectionPublic {
  encryptedSecrets?: McpEncryptedPayload;
}

export interface McpConnectionStore {
  list(): Promise<McpConnectionRecord[]>;
  get(id: string): Promise<McpConnectionRecord | null>;
  upsert(record: McpConnectionRecord): Promise<McpConnectionRecord>;
  delete(id: string): Promise<boolean>;
  flush?(): Promise<void>;
}

export interface OpenMcpClientResult {
  client: Client;
  transport: Transport;
  close: () => Promise<void>;
  getRecentStderr: () => string;
}

export interface CreateConnectorInput {
  providerId: McpProviderId;
  presetId?: string;
  name?: string;
  transport?: McpTransportKind;
  authMode?: McpAuthMode;
  url?: string;
  command?: string;
  args?: string[];
  bearerToken?: string;
  oauthClientId?: string;
  oauthClientSecret?: string;
  oauthScopes?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
  enabled?: boolean;
}

export interface UpdateConnectorInput {
  name?: string;
  enabled?: boolean;
  url?: string;
  command?: string;
  args?: string[];
  authMode?: McpAuthMode;
  bearerToken?: string;
  oauthClientId?: string;
  oauthClientSecret?: string;
  oauthScopes?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
}

export interface PendingOAuthState {
  state: string;
  connectorId: string;
  redirectUri: string;
  createdAt: number;
}

export interface ResolvedMcpToolkit {
  tools: Record<string, Tool<Record<string, unknown>, unknown>>;
  connectors: McpConnectionPublic[];
  connectionErrors: Array<{
    connectorId: string;
    connectorName: string;
    providerId: McpProviderId;
    error: string;
  }>;
}

export type OAuthFetchAdapter = (baseFetch: FetchLike) => FetchLike;
export type StdioEnvPrepareHook = (
  env: Record<string, string>,
) => Promise<Record<string, string>>;
export type OutputCompactorHook = (value: unknown) => unknown;

export interface IntegrationRegistration {
  catalogItem?: Omit<McpConnectorCatalogItem, "presets">;
  presets?: readonly McpConnectorPresetOption[];
  adaptOAuthFetch?: OAuthFetchAdapter;
  prepareStdioEnv?: StdioEnvPrepareHook;
  compactToolOutput?: OutputCompactorHook;
}

export interface IntegrationRegistrar {
  registerIntegration(
    providerId: McpProviderId,
    registration: IntegrationRegistration,
  ): void;
}

export interface McpIntegration {
  readonly id: string;
  readonly name: string;
  readonly providerId: McpProviderId;
  isEnabled(): boolean;
  register(registrar: IntegrationRegistrar): void;
}
