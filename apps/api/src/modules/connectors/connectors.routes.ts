import {
  getPreconfiguredOAuthClientInfo,
  MCP_CONNECTOR_CATALOG,
  scrubMcpSecret,
  type McpConnectorManager,
} from "@satyaki/mcp";
import { Elysia, t } from "elysia";
import {
  ConnectorIdParamsSchema,
  CreateConnectorBodySchema,
  StartOAuthBodySchema,
  UpdateConnectorBodySchema,
} from "./connectors.schema.js";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildOAuthCallbackRedirectUri(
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

function renderOAuthPopupHtml(payload: {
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

export function createConnectorsRoutes(mcpManager: McpConnectorManager) {
  return new Elysia({
    name: "module:connectors",
    prefix: "/connectors",
  })
    .get("/catalog", ({ request }) => ({
      catalog: MCP_CONNECTOR_CATALOG,
      oauthCallbackUrl: buildOAuthCallbackRedirectUri(request),
      preconfiguredOAuthProviders: MCP_CONNECTOR_CATALOG.filter((item) =>
        Boolean(getPreconfiguredOAuthClientInfo(item.providerId)),
      ).map((item) => item.providerId),
    }))
    .get("/", async () => ({
      connectors: await mcpManager.listConnectors(),
    }))
    .post(
      "/",
      async ({ body, set, request }) => {
        try {
          const created = await mcpManager.createConnector(body);
          const shouldTest =
            body.testOnCreate !== false && created.authMode !== "oauth";

          if (!shouldTest) {
            set.status = 201;
            return { connector: created };
          }

          try {
            const refreshed = await mcpManager.refreshConnector(
              created.id,
              request.signal,
            );
            set.status = 201;
            return { connector: refreshed };
          } catch {
            // Keep persisted connector record with captured error status so user can edit/retry.
            const latest = (await mcpManager.getConnector(created.id)) ?? created;
            set.status = 201;
            return { connector: latest };
          }
        } catch (error) {
          set.status = 400;
          return {
            error: scrubMcpSecret(
              error instanceof Error
                ? error.message
                : "Failed to create connector.",
            ),
          };
        }
      },
      {
        body: CreateConnectorBodySchema,
      },
    )
    .patch(
      "/:id",
      async ({ params, body, set }) => {
        const existing = await mcpManager.getConnector(params.id);
        if (!existing) {
          set.status = 404;
          return { error: "Connector not found." };
        }
        try {
          const updated = await mcpManager.updateConnector(params.id, body);
          return { connector: updated };
        } catch (error) {
          set.status = 400;
          return {
            error: scrubMcpSecret(
              error instanceof Error
                ? error.message
                : "Failed to update connector.",
            ),
          };
        }
      },
      {
        params: ConnectorIdParamsSchema,
        body: UpdateConnectorBodySchema,
      },
    )
    .post(
      "/:id/refresh",
      async ({ params, set, request }) => {
        const existing = await mcpManager.getConnector(params.id);
        if (!existing) {
          set.status = 404;
          return { error: "Connector not found." };
        }
        try {
          const connector = await mcpManager.refreshConnector(
            params.id,
            request.signal,
          );
          return { connector };
        } catch (error) {
          const latest = await mcpManager.getConnector(params.id);
          set.status = 502;
          return {
            connector: latest,
            error: scrubMcpSecret(
              error instanceof Error
                ? error.message
                : "Failed to connect MCP server.",
            ),
          };
        }
      },
      {
        params: ConnectorIdParamsSchema,
      },
    )
    .post(
      "/:id/oauth/start",
      async ({ params, body, request, set }) => {
        const existing = await mcpManager.getConnector(params.id);
        if (!existing) {
          set.status = 404;
          return { error: "Connector not found." };
        }
        try {
          const redirectUri = buildOAuthCallbackRedirectUri(
            request,
            body?.callbackOrigin,
          );
          return await mcpManager.startOAuth(params.id, redirectUri);
        } catch (error) {
          set.status = 400;
          return {
            error: scrubMcpSecret(
              error instanceof Error
                ? error.message
                : "Failed to start MCP OAuth flow.",
            ),
          };
        }
      },
      {
        params: ConnectorIdParamsSchema,
        body: StartOAuthBodySchema,
      },
    )
    .get(
      "/oauth/callback",
      async ({ query }) => {
        if (query.error) {
          return renderOAuthPopupHtml({
            ok: false,
            message: query.error_description || query.error,
          });
        }
        if (!query.state || !query.code) {
          return renderOAuthPopupHtml({
            ok: false,
            message: "Missing OAuth authorization code or state parameter.",
          });
        }
        try {
          const connector = await mcpManager.completeOAuth(
            query.state,
            query.code,
          );
          return renderOAuthPopupHtml({
            ok: true,
            connectorId: connector.id,
            message: `Connected ${connector.name} with ${connector.toolCount} MCP tool${connector.toolCount === 1 ? "" : "s"}. You can return to Satyaki AI.`,
          });
        } catch (error) {
          return renderOAuthPopupHtml({
            ok: false,
            message: scrubMcpSecret(
              error instanceof Error
                ? error.message
                : "Failed to complete MCP OAuth authorization.",
            ),
          });
        }
      },
      {
        query: t.Object({
          code: t.Optional(t.String()),
          state: t.Optional(t.String()),
          error: t.Optional(t.String()),
          error_description: t.Optional(t.String()),
        }),
      },
    )
    .delete(
      "/:id",
      async ({ params, set }) => {
        const deleted = await mcpManager.deleteConnector(params.id);
        if (!deleted) {
          set.status = 404;
          return { error: "Connector not found." };
        }
        return { deleted: true };
      },
      {
        params: ConnectorIdParamsSchema,
      },
    );
}
