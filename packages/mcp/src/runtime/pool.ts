import { FileMcpConnectionStore } from "../storage/file-store.js";
import type { McpConnectionPublic } from "@satyaki/types";
import { isAuthFailureError } from "../core/errors.js";
import type {
  CreateConnectorInput,
  McpConnectionRecord,
  McpConnectionStore,
  UpdateConnectorInput,
} from "../core/types.js";
import {
  DEFAULT_REGISTRY,
  type RegisteredIntegrationsSnapshot,
} from "../registry.js";
import {
  OAuthPendingStateRegistry,
  type OAuthPendingStateStore,
} from "./oauth-state.js";
import { beginOAuthAuthorization, finishOAuthAuthorization } from "./oauth.js";
import {
  buildNewConnectorRecord,
  buildPatchedConnectorRecord,
} from "./connector-records.js";
import { discoverConnectorTools, invokeClientTool } from "./client-tools.js";
import { stripSecretsForPublic } from "./store.js";
import { McpConnectionPool } from "./connection-pool.js";
import {
  createConnectorClientOpener,
  type ConnectorClientOptions,
} from "./connector-client.js";

export type { OpenClientFn } from "./connector-client.js";

export interface McpConnectorManagerOptions extends Partial<ConnectorClientOptions> {
  maxConnections?: number;
  idleTtlMs?: number;
  callTimeoutMs?: number;
  oauthStates?: OAuthPendingStateStore;
}

/** Coordinates persisted connector configuration, OAuth, and pooled tool access. */
export class McpConnectorManager {
  readonly store: McpConnectionStore;
  readonly registry: RegisteredIntegrationsSnapshot;
  readonly oauthStates: OAuthPendingStateStore;
  private readonly secretKey?: string;
  private readonly fetchFn: ConnectorClientOptions["fetchFn"];
  private readonly callTimeoutMs: number;
  private readonly connections: McpConnectionPool;

  constructor(options?: McpConnectorManagerOptions) {
    this.store = options?.store ?? new FileMcpConnectionStore();
    this.registry = options?.registry ?? DEFAULT_REGISTRY;
    this.oauthStates = options?.oauthStates ?? new OAuthPendingStateRegistry();
    this.secretKey = options?.secretKey;
    this.fetchFn = options?.fetchFn;
    this.callTimeoutMs = Math.max(500, options?.callTimeoutMs ?? 30_000);
    this.connections = new McpConnectionPool({
      maxConnections: options?.maxConnections,
      idleTtlMs: options?.idleTtlMs,
      openConnection: createConnectorClientOpener({
        ...options,
        store: this.store,
        registry: this.registry,
      }),
      onConnectionError: async (id, error) => {
        const authFailure =
          isAuthFailureError(error) ||
          (error instanceof Error && isAuthFailureError(error.cause));
        await this.markRecordStatus(
          id,
          authFailure ? "requires_auth" : "error",
          {
            lastError:
              error instanceof Error
                ? error.message
                : "Failed to connect MCP server.",
          },
        );
      },
    });
  }

  async listConnectors(): Promise<McpConnectionPublic[]> {
    const records = await this.store.list();
    return records
      .map(stripSecretsForPublic)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async getConnector(id: string): Promise<McpConnectionPublic | null> {
    const record = await this.store.get(id);
    return record ? stripSecretsForPublic(record) : null;
  }

  async createConnector(
    input: CreateConnectorInput,
  ): Promise<McpConnectionPublic> {
    this.connections.assertOpen();
    const persisted = await this.store.upsert(
      buildNewConnectorRecord(input, this.secretKey, this.registry),
    );
    return stripSecretsForPublic(persisted);
  }

  async updateConnector(
    id: string,
    patch: UpdateConnectorInput,
  ): Promise<McpConnectionPublic> {
    const existing = await this.store.get(id);
    if (!existing) throw new Error(`MCP connector '${id}' not found.`);

    const credentialsChanged =
      patch.url !== undefined ||
      patch.command !== undefined ||
      patch.args !== undefined ||
      patch.authMode !== undefined ||
      patch.bearerToken !== undefined ||
      patch.oauthClientId !== undefined ||
      patch.oauthClientSecret !== undefined ||
      patch.oauthScopes !== undefined ||
      patch.headers !== undefined ||
      patch.env !== undefined;

    if (credentialsChanged || patch.enabled === false) {
      await this.connections.invalidate(id);
    }

    const saved = await this.store.upsert(
      buildPatchedConnectorRecord(existing, patch, this.secretKey),
    );
    return stripSecretsForPublic(saved);
  }

  async deleteConnector(id: string): Promise<boolean> {
    await this.connections.invalidate(id, true);
    return this.store.delete(id);
  }

  async startOAuth(
    id: string,
    redirectUri: string,
  ): Promise<
    | { status: "authorized"; connector: McpConnectionPublic }
    | {
        status: "redirect";
        authorizationUrl: string;
        state: string;
        callbackOrigin: string;
      }
  > {
    const record = await this.store.get(id);
    if (!record) throw new Error(`MCP connector '${id}' not found.`);

    const result = await beginOAuthAuthorization({
      record,
      redirectUri,
      store: this.store,
      stateRegistry: this.oauthStates,
      secretKey: this.secretKey,
      fetchFn: this.fetchFn,
      registry: this.registry,
    });

    if (result.status === "authorized") {
      return {
        status: "authorized",
        connector: await this.refreshConnector(id),
      };
    }

    await this.markRecordStatus(id, "requires_auth", { lastError: undefined });
    return result;
  }

  async completeOAuth(
    state: string,
    code: string,
  ): Promise<McpConnectionPublic> {
    const record = await finishOAuthAuthorization({
      state,
      code,
      store: this.store,
      stateRegistry: this.oauthStates,
      secretKey: this.secretKey,
      fetchFn: this.fetchFn,
      registry: this.registry,
    });

    await this.connections.invalidate(record.id);
    return this.refreshConnector(record.id);
  }

  private async markRecordStatus(
    id: string,
    status: McpConnectionPublic["status"],
    extra?: Partial<
      Pick<
        McpConnectionRecord,
        "tools" | "toolCount" | "lastError" | "lastSyncedAt"
      >
    >,
  ): Promise<McpConnectionPublic> {
    const record = await this.store.get(id);
    if (!record) throw new Error(`MCP connector '${id}' not found.`);
    const updated = await this.store.upsert({
      ...record,
      status,
      ...extra,
      updatedAt: new Date().toISOString(),
    });
    return stripSecretsForPublic(updated);
  }

  ensureConnected(id: string, signal?: AbortSignal) {
    return this.connections.ensureConnected(id, signal);
  }

  async refreshConnector(
    id: string,
    signal?: AbortSignal,
  ): Promise<McpConnectionPublic> {
    const record = await this.store.get(id);
    if (!record) throw new Error(`MCP connector '${id}' not found.`);

    const discovered = await this.connections.useConnection(
      id,
      signal,
      (client) =>
        discoverConnectorTools({
          client,
          slug: record.slug,
          timeoutMs: this.callTimeoutMs,
          signal,
        }),
    );
    return this.markRecordStatus(id, "connected", {
      tools: discovered,
      toolCount: discovered.length,
      lastError: undefined,
      lastSyncedAt: new Date().toISOString(),
    });
  }

  async callTool(
    connectorId: string,
    toolName: string,
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<{ content: unknown; isError: boolean }> {
    let dispatched = false;
    const executeAttempt = () =>
      this.connections.useConnection(connectorId, signal, (client) => {
        dispatched = true;
        return invokeClientTool({
          client,
          toolName,
          args,
          timeoutMs: this.callTimeoutMs,
          signal,
        });
      });

    try {
      return await executeAttempt();
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      const transientClose =
        !signal?.aborted &&
        (message.includes("closed") ||
          message.includes("not connected") ||
          message.includes("eof"));

      if (transientClose) {
        await this.connections.closeActiveConnection(connectorId);
        // A lost response can follow a successful remote write.
        if (!dispatched) return executeAttempt();
      }
      throw error;
    }
  }

  get activeConnectionCount(): number {
    return this.connections.size;
  }

  async disposeAll(): Promise<void> {
    await this.oauthStates.dispose();
    await this.connections.dispose();
    await this.store.flush?.();
  }
}
