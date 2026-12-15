"use client";

import { API_URL, startMcpConnectorOAuth } from "@/lib/api";

export interface OAuthPopupResult {
  ok: boolean;
  connectorId?: string;
  error?: string;
}

/**
 * Initiates MCP OAuth 2.1 + PKCE in a popup window, cleaning up message,
 * close-watcher timers, and abort listeners deterministically on completion,
 * cancel, unmount, or timeout.
 */
export async function authorizeConnectorInPopup(
  connectorId: string,
  signal?: AbortSignal,
): Promise<OAuthPopupResult> {
  if (signal?.aborted) {
    return { ok: false, connectorId };
  }

  const started = await startMcpConnectorOAuth(connectorId, API_URL);
  if (signal?.aborted) {
    return { ok: false, connectorId };
  }
  if (started.status === "authorized") {
    return { ok: true, connectorId: started.connector.id };
  }

  if (typeof window === "undefined") {
    throw new Error("OAuth authorization popup requires a browser window.");
  }

  const width = 520;
  const height = 660;
  const left = Math.max(
    0,
    Math.round(window.screenX + (window.outerWidth - width) / 2),
  );
  const top = Math.max(
    0,
    Math.round(window.screenY + (window.outerHeight - height) / 2),
  );
  const popup = window.open(
    started.authorizationUrl,
    `satyaki_mcp_oauth_${connectorId}`,
    `popup=yes,width=${width},height=${height},left=${left},top=${top}`,
  );

  if (!popup) {
    throw new Error(
      "Popup was blocked by the browser. Please allow popups for this site and try again.",
    );
  }

  const expectedApiOrigin = new URL(API_URL).origin;
  const expectedCallbackOrigin = started.callbackOrigin
    ? (() => {
        try {
          return new URL(started.callbackOrigin).origin;
        } catch {
          return null;
        }
      })()
    : null;

  return new Promise<OAuthPopupResult>((resolve) => {
    let settled = false;
    let pollId: number | null = null;
    let timeoutId: number | null = null;

    const closePopup = () => {
      try {
        popup.close();
      } catch {
        // Ignore cross-origin close restrictions
      }
    };

    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      signal?.removeEventListener("abort", onAbort);
      if (pollId !== null) {
        window.clearInterval(pollId);
        pollId = null;
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const finish = (result: OAuthPopupResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const onAbort = () => {
      closePopup();
      finish({ ok: false, connectorId });
    };

    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== expectedApiOrigin &&
        event.origin !== expectedCallbackOrigin
      ) {
        return;
      }
      const data = event.data as
        | { type?: unknown; ok?: unknown; connectorId?: unknown; error?: unknown }
        | undefined;
      if (!data || data.type !== "satyaki-mcp-oauth") return;
      finish({
        ok: Boolean(data.ok),
        connectorId:
          typeof data.connectorId === "string" ? data.connectorId : connectorId,
        error: typeof data.error === "string" ? data.error : undefined,
      });
    };

    window.addEventListener("message", onMessage);
    signal?.addEventListener("abort", onAbort, { once: true });

    pollId = window.setInterval(() => {
      if (popup.closed) {
        finish({
          ok: false,
          connectorId,
          error: "Authorization window was closed before completing.",
        });
      }
    }, 350);

    timeoutId = window.setTimeout(() => {
      closePopup();
      finish({
        ok: false,
        connectorId,
        error: "OAuth authorization timed out.",
      });
    }, 5 * 60 * 1000);
  });
}
