import {
  getPreconfiguredOAuthClientInfo,
  scrubMcpSecret,
  type CreateConnectorInput,
  type McpConnectorManager,
  type UpdateConnectorInput,
} from "@satyaki/mcp";
import {
  AppError,
  badRequestError,
  notFoundError,
} from "../../common/errors/app-error.js";

function sanitizeErrorMessage(error: unknown, fallback: string): string {
  return scrubMcpSecret(error instanceof Error ? error.message : fallback);
}

export function createConnectorsService(mcpManager: McpConnectorManager) {
  async function requireConnector(id: string) {
    const existing = await mcpManager.getConnector(id);
    if (!existing) {
      throw notFoundError("Connector not found.");
    }
    return existing;
  }

  return {
    getCatalog(oauthCallbackUrl: string) {
      const catalog = mcpManager.registry.catalog;
      return {
        catalog,
        oauthCallbackUrl,
        preconfiguredOAuthProviders: catalog
          .filter((item) =>
            Boolean(getPreconfiguredOAuthClientInfo(item.providerId)),
          )
          .map((item) => item.providerId),
      };
    },

    async listConnectors() {
      return { connectors: await mcpManager.listConnectors() };
    },

    async createConnector(
      body: CreateConnectorInput & { testOnCreate?: boolean },
      signal: AbortSignal,
    ) {
      let created;
      try {
        created = await mcpManager.createConnector(body);
      } catch (error) {
        throw badRequestError(
          sanitizeErrorMessage(error, "Failed to create connector."),
          "CONNECTOR_CREATE_FAILED",
          error,
        );
      }

      const shouldTest =
        body.testOnCreate !== false && created.authMode !== "oauth";
      if (!shouldTest) {
        return { connector: created };
      }

      try {
        const refreshed = await mcpManager.refreshConnector(created.id, signal);
        return { connector: refreshed };
      } catch {
        // Keep persisted connector record with captured error status so user can edit/retry.
        const latest = (await mcpManager.getConnector(created.id)) ?? created;
        return { connector: latest };
      }
    },

    async updateConnector(id: string, body: UpdateConnectorInput) {
      await requireConnector(id);
      try {
        const connector = await mcpManager.updateConnector(id, body);
        return { connector };
      } catch (error) {
        throw badRequestError(
          sanitizeErrorMessage(error, "Failed to update connector."),
          "CONNECTOR_UPDATE_FAILED",
          error,
        );
      }
    },

    async refreshConnector(id: string, signal: AbortSignal) {
      await requireConnector(id);
      try {
        const connector = await mcpManager.refreshConnector(id, signal);
        return { connector };
      } catch (error) {
        const latest = await mcpManager.getConnector(id);
        throw new AppError(
          502,
          "CONNECTOR_REFRESH_FAILED",
          sanitizeErrorMessage(error, "Failed to connect MCP server."),
          {
            cause: error,
            details: { connector: latest },
          },
        );
      }
    },

    async startOAuth(id: string, redirectUri: string) {
      await requireConnector(id);
      try {
        return await mcpManager.startOAuth(id, redirectUri);
      } catch (error) {
        throw badRequestError(
          sanitizeErrorMessage(error, "Failed to start MCP OAuth flow."),
          "OAUTH_START_FAILED",
          error,
        );
      }
    },

    completeOAuth(state: string, code: string) {
      return mcpManager.completeOAuth(state, code);
    },

    async deleteConnector(id: string) {
      const deleted = await mcpManager.deleteConnector(id);
      if (!deleted) {
        throw notFoundError("Connector not found.");
      }
      return { deleted: true as const };
    },
  };
}
