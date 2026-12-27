import { API_URL, api, requestApiData } from "../client";
import type { OAuthStartResult } from "./types";

export async function startMcpConnectorOAuth(
  id: string,
  callbackOrigin?: string,
  signal?: AbortSignal,
): Promise<OAuthStartResult> {
  const data = await requestApiData(
    () =>
      api.api
        .connectors({ id })
        .oauth.start.post({ callbackOrigin: callbackOrigin ?? API_URL }, { fetch: { signal } }),
    "Failed to start MCP OAuth flow",
  );
  if (!("status" in data)) {
    throw new Error("Failed to start MCP OAuth flow");
  }
  return data as OAuthStartResult;
}
