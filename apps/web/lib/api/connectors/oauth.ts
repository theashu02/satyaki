import { API_URL, api, unwrapApiError } from "../client";
import type { OAuthStartResult } from "./types";

export async function startMcpConnectorOAuth(
  id: string,
  callbackOrigin?: string,
  signal?: AbortSignal,
): Promise<OAuthStartResult> {
  const response = await api.api
    .connectors({ id })
    .oauth.start.post(
      { callbackOrigin: callbackOrigin ?? API_URL },
      { fetch: { signal } },
    );
  if (response.error || !("status" in response.data)) {
    throw unwrapApiError(response.error, "Failed to start MCP OAuth flow");
  }
  return response.data as OAuthStartResult;
}
