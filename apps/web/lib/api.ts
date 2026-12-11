import { treaty, type Treaty } from "@elysiajs/eden";
import type { App } from "@satyaki/api";
import type {
  CompareRequest,
  GenerateImageRequest,
  McpAuthMode,
  McpConnectionPublic,
  McpConnectorCatalogItem,
  McpProviderId,
  McpTransportKind,
} from "@satyaki/types";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export const api: Treaty.Create<App> = treaty<App>(API_URL, {
  fetch: { credentials: "include" },
  throwHttpError: true,
  parseDate: false,
});

export type ApiHealthData = NonNullable<
  Awaited<ReturnType<typeof api.api.health.get>>["data"]
>;

export async function getApiHealth(
  signal?: AbortSignal,
): Promise<ApiHealthData> {
  const response = await api.api.health.get({ fetch: { signal } });
  if (response.error) {
    throw new Error(`API health request failed (${response.status})`);
  }
  return response.data;
}

export async function postCompareStream(params: {
  body: CompareRequest;
  signal?: AbortSignal;
}) {
  const response = await api.api.compare.post(params.body, {
    fetch: { signal: params.signal },
  });
  if (response.error) {
    throw new Error(`Compare request failed (${response.status})`);
  }
  return response.data;
}

export async function postImageGenerateStream(params: {
  body: GenerateImageRequest;
  signal?: AbortSignal;
}) {
  const response = await api.api.images.generate.post(params.body, {
    fetch: { signal: params.signal },
  });
  if (response.error) {
    throw new Error(`Image generation failed (${response.status})`);
  }
  return response.data;
}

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

function unwrapApiError(error: unknown, fallback: string): Error {
  if (error instanceof Error) return error;
  if (
    typeof error === "object" &&
    error !== null &&
    "value" in error &&
    typeof (error as { value?: unknown }).value === "object" &&
    (error as { value?: { error?: string } }).value?.error
  ) {
    return new Error((error as { value: { error: string } }).value.error);
  }
  return new Error(fallback);
}

export async function getConnectorsCatalogResponse(
  signal?: AbortSignal,
): Promise<ConnectorsCatalogResponse> {
  const response = await api.api.connectors.catalog.get({ fetch: { signal } });
  if (response.error) {
    throw unwrapApiError(response.error, "Failed to load connector catalog");
  }
  const data = response.data;
  return {
    catalog: [...data.catalog],
    oauthCallbackUrl:
      data.oauthCallbackUrl ??
      `${API_URL.replace(/\/$/, "")}/api/connectors/oauth/callback`,
    preconfiguredOAuthProviders: [...(data.preconfiguredOAuthProviders ?? [])],
  };
}

export async function getConnectorsCatalog(
  signal?: AbortSignal,
): Promise<McpConnectorCatalogItem[]> {
  const data = await getConnectorsCatalogResponse(signal);
  return data.catalog;
}

export async function getConnectorsList(
  signal?: AbortSignal,
): Promise<McpConnectionPublic[]> {
  const response = await api.api.connectors.get({ fetch: { signal } });
  if (response.error) {
    throw unwrapApiError(response.error, "Failed to list MCP connectors");
  }
  return response.data.connectors;
}

export async function createMcpConnector(
  body: CreateConnectorPayload,
): Promise<McpConnectionPublic> {
  const response = await api.api.connectors.post(body);
  if (response.error || !("connector" in response.data) || !response.data.connector) {
    throw unwrapApiError(response.error, "Failed to create MCP connector");
  }
  return response.data.connector;
}

export async function updateMcpConnector(
  id: string,
  body: UpdateConnectorPayload,
): Promise<McpConnectionPublic> {
  const response = await api.api.connectors({ id }).patch(body);
  if (response.error || !("connector" in response.data) || !response.data.connector) {
    throw unwrapApiError(response.error, "Failed to update MCP connector");
  }
  return response.data.connector;
}

export async function refreshMcpConnector(
  id: string,
): Promise<McpConnectionPublic> {
  const response = await api.api.connectors({ id }).refresh.post();
  if (response.error || !("connector" in response.data) || !response.data.connector) {
    throw unwrapApiError(response.error, "Failed to connect or refresh MCP server");
  }
  return response.data.connector;
}

export async function deleteMcpConnector(id: string): Promise<boolean> {
  const response = await api.api.connectors({ id }).delete();
  if (response.error) {
    throw unwrapApiError(response.error, "Failed to delete MCP connector");
  }
  return true;
}

export async function startMcpConnectorOAuth(
  id: string,
  callbackOrigin?: string,
): Promise<
  | { status: "authorized"; connector: McpConnectionPublic }
  | {
      status: "redirect";
      authorizationUrl: string;
      state: string;
      callbackOrigin?: string;
    }
> {
  const response = await api.api.connectors({ id }).oauth.start.post({
    callbackOrigin: callbackOrigin ?? API_URL,
  });
  if (response.error || !("status" in response.data)) {
    throw unwrapApiError(response.error, "Failed to start MCP OAuth flow");
  }
  return response.data as
    | { status: "authorized"; connector: McpConnectionPublic }
    | {
        status: "redirect";
        authorizationUrl: string;
        state: string;
        callbackOrigin?: string;
      };
}
