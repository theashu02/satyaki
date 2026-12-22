import { scrubMcpSecret, type McpConnectorManager } from "@satyaki/mcp";
import { Elysia, status } from "elysia";
import {
  buildOAuthCallbackRedirectUri,
  buildOAuthClientMetadataDocument,
  renderOAuthPopupHtml,
} from "./oauth-callback.js";
import {
  ConnectorIdParamsSchema,
  CreateConnectorBodySchema,
  OAuthCallbackQuerySchema,
  StartOAuthBodySchema,
  UpdateConnectorBodySchema,
} from "./model.js";
import { createConnectorsService } from "./service.js";

export function createConnectorsRoutes(mcpManager: McpConnectorManager) {
  const service = createConnectorsService(mcpManager);

  return new Elysia({
    name: "module:connectors",
    prefix: "/connectors",
  })
    .get("/catalog", ({ request }) =>
      service.getCatalog(buildOAuthCallbackRedirectUri(request)),
    )
    .get("/", () => service.listConnectors())
    .post(
      "/",
      async ({ body, request }) =>
        status(201, await service.createConnector(body, request.signal)),
      { body: CreateConnectorBodySchema },
    )
    .patch(
      "/:id",
      ({ params, body }) => service.updateConnector(params.id, body),
      {
        params: ConnectorIdParamsSchema,
        body: UpdateConnectorBodySchema,
      },
    )
    .post(
      "/:id/refresh",
      ({ params, request }) =>
        service.refreshConnector(params.id, request.signal),
      { params: ConnectorIdParamsSchema },
    )
    .post(
      "/:id/oauth/start",
      ({ params, body, request }) =>
        service.startOAuth(
          params.id,
          buildOAuthCallbackRedirectUri(request, body?.callbackOrigin),
        ),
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
          const connector = await service.completeOAuth(query.state, query.code);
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
      { query: OAuthCallbackQuerySchema },
    )
    .delete(
      "/:id",
      ({ params }) => service.deleteConnector(params.id),
      { params: ConnectorIdParamsSchema },
    );
}
