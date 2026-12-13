function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildOAuthCallbackRedirectUri(
  request: Request,
  overrideOrigin?: string,
): string {
  const configuredBase = process.env.API_PUBLIC_URL?.trim();
  if (configuredBase) {
    return new URL("/api/connectors/oauth/callback", configuredBase).toString();
  }

  if (overrideOrigin?.trim()) {
    try {
      const parsed = new URL(overrideOrigin.trim());
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return new URL("/api/connectors/oauth/callback", parsed.origin).toString();
      }
    } catch {
      // Ignore invalid overrideOrigin and derive from incoming request
    }
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "http";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}/api/connectors/oauth/callback`;
  }

  return new URL("/api/connectors/oauth/callback", request.url).toString();
}

export function renderOAuthPopupHtml(payload: {
  ok: boolean;
  connectorId?: string;
  message: string;
}): Response {
  const jsonPayload = JSON.stringify({
    type: "satyaki-mcp-oauth",
    ok: payload.ok,
    connectorId: payload.connectorId,
    error: payload.ok ? undefined : payload.message,
  });

  const safeTitle = payload.ok
    ? "MCP Connector Authorized"
    : "MCP Authorization Failed";
  const safeMessage = escapeHtml(payload.message);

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

