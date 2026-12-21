import {
  getPreconfiguredOAuthClientInfo,
  scrubMcpSecret,
  type McpConnectorManager,
} from "@satyaki/mcp";
import { Elysia, t } from "elysia";
import {
  buildOAuthCallbackRedirectUri,
  buildOAuthClientMetadataDocument,
  renderOAuthPopupHtml,
} from "./oauth-callback.js";
import {
  ConnectorIdParamsSchema,
  CreateConnectorBodySchema,
  StartOAuthBodySchema,
  UpdateConnectorBodySchema,
} from "./model.js";

export function createConnectorsRoutes(mcpManager: McpConnectorManager) {
  return new Elysia({
    name: "module:connectors",
    prefix: "/connectors",
  })
    .get("/catalog", ({ request }) => ({
      catalog: mcpManager.registry.catalog,
      oauthCallbackUrl: buildOAuthCallbackRedirectUri(request),
      preconfiguredOAuthProviders: mcpManager.registry.catalog
        .filter((item) =>
          Boolean(getPreconfiguredOAuthClientInfo(item.providerId)),
        )
        .map((item) => item.providerId),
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
            const latest =
              (await mcpManager.getConnector(created.id)) ?? created;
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
    .get("/oauth/client-metadata.json", ({ request }) =>
      Response.json(buildOAuthClientMetadataDocument(request), {
        headers: {
          "Cache-Control": "public, max-age=3600",
        },
      }),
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
