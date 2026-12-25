import { getOAuthClientMetadataUrl } from "@satyaki/mcp";
import { getApiPublicUrl } from "../../config/env.js";

function serializeScriptJson(value: unknown): string {
  // Escape HTML/script breakouts and JS line separators for safe inline <script> embedding.
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function resolveOAuthBaseOrigin(
  request: Request,
  overrideOrigin?: string,
): string {
  const configuredBase = getApiPublicUrl();
  if (configuredBase) {
    return new URL(configuredBase).origin;
  }

  if (overrideOrigin?.trim()) {
    const parsed = URL.parse(overrideOrigin.trim());
    if (
      parsed &&
      (parsed.protocol === "http:" || parsed.protocol === "https:")
    ) {
      return parsed.origin;
    }
  }

  const requestUrl = new URL(request.url);
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  // A TLS proxy may preserve Host and forward only the original scheme.
  const protocol =
    forwardedProto === "http" || forwardedProto === "https"
      ? `${forwardedProto}:`
      : requestUrl.protocol;
  return new URL(`${protocol}//${forwardedHost || requestUrl.host}`).origin;
}

function buildCallbackUriFromBase(base: string): string {
  return new URL("/api/connectors/oauth/callback", base).toString();
}

export function buildOAuthCallbackRedirectUri(
  request: Request,
  overrideOrigin?: string,
): string {
  const configuredBase = getApiPublicUrl();
  return buildCallbackUriFromBase(
    configuredBase ?? resolveOAuthBaseOrigin(request, overrideOrigin),
  );
}

export function buildOAuthClientMetadataDocument(request: Request): {
  client_id: string;
  client_name: string;
  client_uri?: string;
  redirect_uris: string[];
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: "none";
} {
  const configuredBase = getApiPublicUrl();
  const origin = configuredBase
    ? new URL(configuredBase).origin
    : resolveOAuthBaseOrigin(request);
  const clientId =
    getOAuthClientMetadataUrl() ??
    new URL("/api/connectors/oauth/client-metadata.json", origin).toString();
  const isHttpsOrigin = origin.startsWith("https://");

  return {
    client_id: clientId,
    client_name: "Satyaki AI",
    ...(isHttpsOrigin ? { client_uri: origin } : {}),
    redirect_uris: [buildCallbackUriFromBase(configuredBase ?? origin)],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  };
}

export function renderOAuthPopupHtml(payload: {
  ok: boolean;
  connectorId?: string;
  message: string;
}): Response {
  const jsonPayload = serializeScriptJson({
    type: "satyaki-mcp-oauth",
    ok: payload.ok,
    connectorId: payload.connectorId,
    error: payload.ok ? undefined : payload.message,
  });

  const safeTitle = payload.ok
    ? "MCP Connector Authorized"
    : "MCP Authorization Failed";
  const safeMessage = Bun.escapeHTML(payload.message);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${safeTitle}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #0f1115; color: #f3f4f6; display: flex; min-height: 100vh; align-items: center; justify-content: center; margin: 0; }
      .card { max-width: 420px; border: 1px solid #272b36; background: #171a21; border-radius: 16px; padding: 24px; text-align: center; }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 14px; color: #a1a7b3; margin: 0 0 16px; line-height: 1.5; }
      button { background: #2563eb; color: #fff; border: 0; border-radius: 10px; padding: 10px 16px; font-size: 13px; cursor: pointer; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${safeTitle}</h1>
      <p>${safeMessage}</p>
      <button onclick="window.close()">Close window</button>
    </div>
    <script>
      (function () {
        var data = ${jsonPayload};
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(data, "*");
        }
        if (data.ok) {
          setTimeout(function () { window.close(); }, 600);
        }
      })();
    </script>
  </body>
</html>`;

  return new Response(html, {
    status: payload.ok ? 200 : 400,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
