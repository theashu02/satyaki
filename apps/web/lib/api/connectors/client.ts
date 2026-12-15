import type {
  McpConnectionPublic,
  McpConnectorCatalogItem,
} from "@satyaki/types";
import { API_URL, api, unwrapApiError } from "../client";
import type {
  ConnectorsCatalogResponse,
  CreateConnectorPayload,
  UpdateConnectorPayload,
} from "./types";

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
  if (
    response.error ||
    !("connector" in response.data) ||
    !response.data.connector
  ) {
    throw unwrapApiError(response.error, "Failed to create MCP connector");
  }
  return response.data.connector;
}

export async function updateMcpConnector(
  id: string,
  body: UpdateConnectorPayload,
): Promise<McpConnectionPublic> {
  const response = await api.api.connectors({ id }).patch(body);
  if (
    response.error ||
    !("connector" in response.data) ||
    !response.data.connector
  ) {
    throw unwrapApiError(response.error, "Failed to update MCP connector");
  }
  return response.data.connector;
}

export async function refreshMcpConnector(
  id: string,
): Promise<McpConnectionPublic> {
  const response = await api.api.connectors({ id }).refresh.post();
  if (
    response.error ||
    !("connector" in response.data) ||
    !response.data.connector
  ) {
    throw unwrapApiError(
      response.error,
      "Failed to connect or refresh MCP server",
    );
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
