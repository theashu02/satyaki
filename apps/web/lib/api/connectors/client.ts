import type { McpConnectionPublic, McpConnectorCatalogItem } from "@satyaki/types";
import { API_URL, api, requestApiData, unwrapApiError } from "../client";
import type {
  ConnectorsCatalogResponse,
  CreateConnectorPayload,
  UpdateConnectorPayload,
} from "./types";

async function requestConnector(
  run: () => Promise<{ data: { connector?: McpConnectionPublic } | object | null; error: unknown }>,
  fallback: string,
): Promise<McpConnectionPublic> {
  try {
    const response = await run();
    const data = response.data;
    if (response.error || !data || !("connector" in data) || !data.connector) {
      throw unwrapApiError(response.error, fallback);
    }
    return data.connector as McpConnectionPublic;
  } catch (error) {
    throw unwrapApiError(error, fallback);
  }
}

export async function getConnectorsCatalogResponse(
  signal?: AbortSignal,
): Promise<ConnectorsCatalogResponse> {
  const data = await requestApiData(
    () => api.api.connectors.catalog.get({ fetch: { signal } }),
    "Failed to load connector catalog",
  );
  return {
    catalog: [...data.catalog],
    oauthCallbackUrl: data.oauthCallbackUrl ?? `${API_URL}/api/connectors/oauth/callback`,
    preconfiguredOAuthProviders: [...(data.preconfiguredOAuthProviders ?? [])],
  };
}

export async function getConnectorsCatalog(
  signal?: AbortSignal,
): Promise<McpConnectorCatalogItem[]> {
  return (await getConnectorsCatalogResponse(signal)).catalog;
}

export async function getConnectorsList(signal?: AbortSignal): Promise<McpConnectionPublic[]> {
  const data = await requestApiData(
    () => api.api.connectors.get({ fetch: { signal } }),
    "Failed to list MCP connectors",
  );
  return data.connectors;
}

export function createMcpConnector(body: CreateConnectorPayload): Promise<McpConnectionPublic> {
  return requestConnector(() => api.api.connectors.post(body), "Failed to create MCP connector");
}

export function updateMcpConnector(
  id: string,
  body: UpdateConnectorPayload,
): Promise<McpConnectionPublic> {
  return requestConnector(
    () => api.api.connectors({ id }).patch(body),
    "Failed to update MCP connector",
  );
}

export function refreshMcpConnector(id: string): Promise<McpConnectionPublic> {
  return requestConnector(
    () => api.api.connectors({ id }).refresh.post(),
    "Failed to connect or refresh MCP server",
  );
}

export async function deleteMcpConnector(id: string): Promise<boolean> {
  await requestApiData(
    () => api.api.connectors({ id }).delete(),
    "Failed to delete MCP connector",
  );
  return true;
}
