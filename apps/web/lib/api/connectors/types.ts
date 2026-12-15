import type {
  McpAuthMode,
  McpConnectionPublic,
  McpConnectorCatalogItem,
  McpProviderId,
  McpTransportKind,
} from "@satyaki/types";

export interface CreateConnectorPayload {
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
  testOnCreate?: boolean;
}

export interface UpdateConnectorPayload {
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

export interface ConnectorsCatalogResponse {
  catalog: McpConnectorCatalogItem[];
  oauthCallbackUrl: string;
  preconfiguredOAuthProviders: McpProviderId[];
}

export type OAuthStartResult =
  | { status: "authorized"; connector: McpConnectionPublic }
  | {
      status: "redirect";
      authorizationUrl: string;
      state: string;
      callbackOrigin?: string;
    };
