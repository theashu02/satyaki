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
  PdfArtifactMetadataResponse,
  PdfJobPublicStatus,
  PdfJobState,
  PdfMode,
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

export interface PdfArtifactListItem {
  id: string;
  chatId: string;
  title: string;
  mode: PdfMode;
  latestVersion: number;
  isSigned: boolean;
  hasUnsupportedForms: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UploadPdfArtifactResponse {
  jobId: string;
  artifactId: string;
  status: PdfJobState;
  deduplicated: boolean;
}

export async function getPdfJobStatus(
  jobId: string,
  signal?: AbortSignal,
): Promise<PdfJobPublicStatus> {
  const response = await api.api["pdf-jobs"]({ jobId }).get({
    fetch: { signal },
  });
  if (response.error || !("jobId" in response.data)) {
    throw unwrapApiError(response.error, "Failed to load PDF job status");
  }
  return response.data as PdfJobPublicStatus;
}

export async function getPdfArtifactMetadata(
  artifactId: string,
  options?: { chatId?: string; beforeVersion?: number; limit?: number; signal?: AbortSignal },
): Promise<PdfArtifactMetadataResponse> {
  const response = await api.api.artifacts({ id: artifactId }).get({
    query: {
      ...(options?.chatId ? { chatId: options.chatId } : {}),
      ...(options?.beforeVersion !== undefined
        ? { beforeVersion: String(options.beforeVersion) }
        : {}),
      ...(options?.limit !== undefined ? { limit: String(options.limit) } : {}),
    },
    fetch: { signal: options?.signal },
  });
  if (response.error || !("artifact" in response.data)) {
    throw unwrapApiError(response.error, "Failed to load PDF metadata");
  }
  return response.data as PdfArtifactMetadataResponse;
}

export async function getChatPdfArtifacts(
  chatId: string,
  signal?: AbortSignal,
): Promise<PdfArtifactListItem[]> {
  const response = await api.api.artifacts.get({
    query: { chatId },
    fetch: { signal },
  });
  if (response.error || !("artifacts" in response.data)) {
    throw unwrapApiError(response.error, "Failed to list chat PDFs");
  }
  return response.data.artifacts as PdfArtifactListItem[];
}

export async function uploadPdfArtifact(params: {
  chatId: string;
  file: File;
  title?: string;
  requestId?: string;
  signal?: AbortSignal;
}): Promise<UploadPdfArtifactResponse> {
  const form = new FormData();
  form.append("chatId", params.chatId);
  form.append("file", params.file, params.file.name);
  if (params.title) {
    form.append("title", params.title);
  }
  if (params.requestId) {
    form.append("requestId", params.requestId);
  }

  const headers: Record<string, string> = {};
  if (params.requestId) {
    headers["Idempotency-Key"] = params.requestId;
  }

  const res = await fetch(`${API_URL.replace(/\/$/, "")}/api/artifacts/upload`, {
    method: "POST",
    body: form,
    credentials: "include",
    headers,
    signal: params.signal,
  });

  const payload = (await res.json().catch(() => null)) as
    | UploadPdfArtifactResponse
    | { error?: string }
    | null;

  if (!res.ok || !payload || !("jobId" in payload)) {
    throw new Error(
      (payload && "error" in payload && payload.error) ||
        `PDF upload failed (${res.status})`,
    );
  }
  return payload;
}

export const PDF_VIEWER_DOCUMENT_OPTIONS: { readonly withCredentials: boolean } =
  Object.freeze({
    withCredentials: true,
  });

export function getPdfVersionFileUrl(
  artifactId: string,
  version: number,
  options?: { download?: boolean; chatId?: string },
): string {
  const base = `${API_URL.replace(/\/$/, "")}/api/artifacts/${encodeURIComponent(artifactId)}/versions/${version}/file`;
  const params = new URLSearchParams();
  if (options?.download) params.set("download", "1");
  if (options?.chatId) params.set("chatId", options.chatId);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}
