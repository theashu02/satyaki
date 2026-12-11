import { randomUUID } from "node:crypto";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import type {
  McpAuthMode,
  McpConnectionPublic,
  McpProviderId,
  McpToolInfo,
  McpTransportKind,
} from "@satyaki/types";
import {
  assertSafeMcpUrl,
  assertSafeStdioSpec,
  findPresetOption,
  getCatalogItem,
} from "./catalog.js";
import { scrubMcpSecret } from "./crypto.js";
import { publicMcpToolName, toConnectorSlug } from "./naming.js";
import {
  beginOAuthAuthorization,
  createPersistedOAuthProvider,
  createSlackCompatibleOAuthFetch,
  finishOAuthAuthorization,
  McpReauthRequiredError,
  normalizeOAuthScopeString,
  OAuthPendingStateRegistry,
} from "./oauth.js";
import {
  FileMcpConnectionStore,
  readSecretsFromRecord,
  readSecretsWithMigrationStatus,
  stripSecretsForPublic,
  writeSecretsToRecord,
  type McpConnectionRecord,
  type McpConnectionStore,
  type McpSecretData,
} from "./store.js";
import {
  createTimeoutSignal,
  openMcpClient,
  type OpenMcpClientResult,
} from "./transport.js";

const DEFAULT_MAX_CONNECTIONS = 16;
const DEFAULT_IDLE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_CALL_TIMEOUT_MS = 30_000;
const DEFAULT_CONNECT_TIMEOUT_MS = 20_000;
const DEFAULT_STDIO_CONNECT_TIMEOUT_MS = 90_000;
const MAX_TOOL_PAGES = 10;
const MAX_TOOLS_PER_CONNECTOR = 250;

export interface CreateConnectorInput {
  providerId: McpProviderId;
  presetId?: string;
  name?: string;
  transport?: McpTransportKind;
  authMode?: McpAuthMode;
  url?: string;
  command?: string;
  args?: string[];
  bearerToken?: string;
  oauthClientId?: string;
  oauthClientSecret?: string;
  oauthScopes?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
  enabled?: boolean;
}

export interface UpdateConnectorInput {
  name?: string;
  enabled?: boolean;
  url?: string;
  command?: string;
  args?: string[];
  authMode?: McpAuthMode;
  bearerToken?: string;
  oauthClientId?: string;
  oauthClientSecret?: string;
  oauthScopes?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
}

interface ActiveConnection {
  connectorId: string;
  client: Client;
  close: () => Promise<void>;
  idleTimer: ReturnType<typeof setTimeout> | null;
  lastUsedAt: number;
  inFlightCalls: number;
}

export type OpenClientFn = (params: {
  record: McpConnectionRecord;
  secrets: McpSecretData;
  authProvider?: ReturnType<typeof createPersistedOAuthProvider>;
  fetchFn?: FetchLike;
  connectTimeoutMs?: number;
  signal?: AbortSignal;
  onClose?: () => void;
}) => Promise<OpenMcpClientResult>;

export interface McpConnectorManagerOptions {
  store?: McpConnectionStore;
  secretKey?: string;
  maxConnections?: number;
  idleTtlMs?: number;
  callTimeoutMs?: number;
  connectTimeoutMs?: number;
  fetchFn?: FetchLike;
  openClient?: OpenClientFn;
}

export class McpConnectorManager {
  readonly store: McpConnectionStore;
  readonly oauthStates: OAuthPendingStateRegistry;
  private readonly secretKey?: string;
  private readonly maxConnections: number;
  private readonly idleTtlMs: number;
  private readonly callTimeoutMs: number;
  private readonly connectTimeoutMs: number;
  private readonly stdioConnectTimeoutMs: number;
  private readonly fetchFn?: FetchLike;
  private readonly openClient: OpenClientFn;

  private readonly active = new Map<string, ActiveConnection>();
  private readonly inFlightConnects = new Map<string, Promise<ActiveConnection>>();
  private readonly epochs = new Map<string, number>();
  private disposed = false;

  constructor(options?: McpConnectorManagerOptions) {
    this.store = options?.store ?? new FileMcpConnectionStore();
    this.oauthStates = new OAuthPendingStateRegistry();
    this.secretKey = options?.secretKey;
    this.maxConnections = Math.max(
      1,
      options?.maxConnections ?? DEFAULT_MAX_CONNECTIONS,
    );
    this.idleTtlMs = Math.max(100, options?.idleTtlMs ?? DEFAULT_IDLE_TTL_MS);
    this.callTimeoutMs = Math.max(
      500,
      options?.callTimeoutMs ?? DEFAULT_CALL_TIMEOUT_MS,
    );
    this.connectTimeoutMs = Math.max(
      500,
      options?.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS,
    );
    this.stdioConnectTimeoutMs = Math.max(
      500,
      options?.connectTimeoutMs ?? DEFAULT_STDIO_CONNECT_TIMEOUT_MS,
    );
    this.fetchFn = options?.fetchFn;
    this.openClient = options?.openClient ?? openMcpClient;
  }

  private nextEpoch(id: string): number {
    const next = (this.epochs.get(id) ?? 0) + 1;
    this.epochs.set(id, next);
    return next;
  }

  private getEpoch(id: string): number {
    return this.epochs.get(id) ?? 0;
  }

  private scheduleIdleTimer(conn: ActiveConnection): void {
    if (conn.idleTimer) {
      clearTimeout(conn.idleTimer);
      conn.idleTimer = null;
    }
    if (this.disposed) return;

    conn.idleTimer = setTimeout(() => {
      if (conn.inFlightCalls > 0) {
        this.scheduleIdleTimer(conn);
        return;
      }
      void this.closeActiveConnection(conn.connectorId);
    }, this.idleTtlMs);
    conn.idleTimer.unref?.();
  }

  private touchConnection(conn: ActiveConnection): void {
    conn.lastUsedAt = Date.now();
    // Refresh LRU order in the Map
    if (this.active.get(conn.connectorId) === conn) {
      this.active.delete(conn.connectorId);
      this.active.set(conn.connectorId, conn);
    }
    this.scheduleIdleTimer(conn);
  }

  private async closeActiveConnection(id: string): Promise<void> {
    const conn = this.active.get(id);
    if (!conn) return;
    this.active.delete(id);
    if (conn.idleTimer) {
      clearTimeout(conn.idleTimer);
      conn.idleTimer = null;
    }
    await conn.close().catch(() => {});
  }

  private evictLruIfNeeded(excludeId?: string): void {
    while (this.active.size >= this.maxConnections) {
      let victimId: string | undefined;
      for (const [id, conn] of this.active.entries()) {
        if (id !== excludeId && conn.inFlightCalls === 0) {
          victimId = id;
          break;
        }
      }
      if (!victimId) break;
      void this.closeActiveConnection(victimId);
    }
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
    if (this.disposed) {
      throw new Error("MCP connector manager has been shut down.");
    }

    const catalogItem = getCatalogItem(input.providerId);
    const preset = findPresetOption(input.providerId, input.presetId);
    const transport =
      input.transport ?? preset?.transport ?? catalogItem.defaultTransport;
    const authMode =
      input.authMode ?? preset?.authMode ?? catalogItem.supportedAuthModes[0] ?? "token";

    const name = input.name?.trim() || preset?.label || catalogItem.name;
    const id = `mcp_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const slug = toConnectorSlug(`${input.providerId}-${name}-${id.slice(-4)}`);

    let validatedUrl: string | undefined;
    let validatedCommand: string | undefined;
    let validatedArgs: string[] | undefined;

    if (transport === "http") {
      const rawUrl = input.url?.trim() || preset?.url || catalogItem.defaultUrl;
      if (!rawUrl) {
        throw new Error("HTTP MCP connector requires a server URL.");
      }
      validatedUrl = assertSafeMcpUrl(rawUrl).toString();
    } else {
      const command = input.command?.trim() || preset?.command;
      const args = input.args ?? preset?.args ?? [];
      if (!command) {
        throw new Error("Stdio MCP connector requires a command.");
      }
      const checked = assertSafeStdioSpec(command, args);
      validatedCommand = checked.command;
      validatedArgs = checked.args;
    }

    const normalizedScopes = normalizeOAuthScopeString(input.oauthScopes);
    const now = new Date().toISOString();
    const baseRecord: McpConnectionRecord = {
      id,
      providerId: input.providerId,
      presetId: preset?.id,
      name,
      slug,
      transport,
      authMode,
      url: validatedUrl,
      command: validatedCommand,
      args: validatedArgs,
      ...(normalizedScopes ? { oauthScopes: normalizedScopes } : {}),
      hasCredentials: false,
      enabled: input.enabled ?? true,
      status: authMode === "oauth" ? "requires_auth" : "disconnected",
      tools: [],
      toolCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    const trimmedClientId = input.oauthClientId?.trim();
    const trimmedClientSecret = input.oauthClientSecret?.trim();
    const secrets: McpSecretData = {
      ...(input.bearerToken?.trim()
        ? { bearerToken: input.bearerToken.trim() }
        : {}),
      ...(trimmedClientId
        ? {
            oauthClientInfo: {
              client_id: trimmedClientId,
              ...(trimmedClientSecret
                ? { client_secret: trimmedClientSecret }
                : {}),
            },
          }
        : {}),
      ...(input.headers && Object.keys(input.headers).length > 0
        ? { headers: input.headers }
        : {}),
      ...(input.env && Object.keys(input.env).length > 0
        ? { env: input.env }
        : {}),
    };

    const persisted = await this.store.upsert(
      writeSecretsToRecord(baseRecord, secrets, this.secretKey),
    );
    return stripSecretsForPublic(persisted);
  }

  async updateConnector(
    id: string,
    patch: UpdateConnectorInput,
  ): Promise<McpConnectionPublic> {
    const existing = await this.store.get(id);
    if (!existing) {
      throw new Error(`MCP connector '${id}' not found.`);
    }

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
      this.nextEpoch(id);
      await this.closeActiveConnection(id);
    }

    let nextUrl = existing.url;
    if (patch.url !== undefined) {
      nextUrl = patch.url.trim()
        ? assertSafeMcpUrl(patch.url.trim()).toString()
        : undefined;
    }

    let nextCommand = existing.command;
    let nextArgs = existing.args;
    if (patch.command !== undefined || patch.args !== undefined) {
      const cmd = patch.command?.trim() ?? existing.command ?? "";
      const args = patch.args ?? existing.args ?? [];
      if (existing.transport === "stdio") {
        const checked = assertSafeStdioSpec(cmd, args);
        nextCommand = checked.command;
        nextArgs = checked.args;
      }
    }

    const currentSecrets = readSecretsFromRecord(existing, this.secretKey);
    const nextSecrets: McpSecretData = { ...currentSecrets };
    if (patch.bearerToken !== undefined) {
      const trimmed = patch.bearerToken.trim();
      if (trimmed) nextSecrets.bearerToken = trimmed;
      else delete nextSecrets.bearerToken;
    }
    if (patch.oauthClientId !== undefined || patch.oauthClientSecret !== undefined) {
      const nextClientId =
        patch.oauthClientId !== undefined
          ? patch.oauthClientId.trim()
          : nextSecrets.oauthClientInfo?.client_id ?? "";
      const existingSecret =
        nextSecrets.oauthClientInfo &&
        "client_secret" in nextSecrets.oauthClientInfo
          ? nextSecrets.oauthClientInfo.client_secret
          : undefined;
      const nextClientSecret =
        patch.oauthClientSecret !== undefined
          ? patch.oauthClientSecret.trim()
          : existingSecret;
      if (nextClientId) {
        nextSecrets.oauthClientInfo = {
          client_id: nextClientId,
          ...(nextClientSecret ? { client_secret: nextClientSecret } : {}),
        };
      } else {
        delete nextSecrets.oauthClientInfo;
      }
      // Reset cached tokens/discovery when OAuth client credentials change.
      delete nextSecrets.oauthTokens;
      delete nextSecrets.oauthCodeVerifier;
      delete nextSecrets.oauthDiscoveryState;
    }
    if (patch.headers !== undefined) {
      nextSecrets.headers = patch.headers;
    }
    if (patch.env !== undefined) {
      nextSecrets.env = patch.env;
    }

    const updatedScopes =
      patch.oauthScopes !== undefined
        ? normalizeOAuthScopeString(patch.oauthScopes)
        : existing.oauthScopes;

    const updatedRecord: McpConnectionRecord = {
      ...existing,
      ...(patch.name !== undefined && patch.name.trim()
        ? { name: patch.name.trim() }
        : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      ...(patch.authMode !== undefined ? { authMode: patch.authMode } : {}),
      url: nextUrl,
      command: nextCommand,
      args: nextArgs,
      oauthScopes: updatedScopes,
      updatedAt: new Date().toISOString(),
    };

    const saved = await this.store.upsert(
      writeSecretsToRecord(updatedRecord, nextSecrets, this.secretKey),
    );
    return stripSecretsForPublic(saved);
  }

  async deleteConnector(id: string): Promise<boolean> {
    this.nextEpoch(id);
    await this.closeActiveConnection(id);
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
    if (!record) {
      throw new Error(`MCP connector '${id}' not found.`);
    }

    const result = await beginOAuthAuthorization({
      record,
      redirectUri,
      store: this.store,
      stateRegistry: this.oauthStates,
      secretKey: this.secretKey,
      fetchFn: this.fetchFn,
    });

    if (result.status === "authorized") {
      const synced = await this.refreshConnector(id);
      return { status: "authorized", connector: synced };
    }

    // Re-read the latest persisted record so OAuth secrets written during
    // beginOAuthAuthorization (oauthClientInfo, oauthCodeVerifier, discoveryState)
    // are preserved instead of overwritten with the stale pre-OAuth snapshot.
    await this.markRecordStatus(id, "requires_auth", {
      lastError: undefined,
    });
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
    });

    this.nextEpoch(record.id);
    await this.closeActiveConnection(record.id);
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
    if (!record) {
      throw new Error(`MCP connector '${id}' not found.`);
    }
    const updated = await this.store.upsert({
      ...record,
      status,
      ...extra,
      updatedAt: new Date().toISOString(),
    });
    return stripSecretsForPublic(updated);
  }

  /**
   * Returns an active pooled MCP connection, deduplicating concurrent connects
   * per connector ID so duplicate handshakes or stdio processes are never spawned.
   */
  async ensureConnected(
    id: string,
    signal?: AbortSignal,
  ): Promise<ActiveConnection> {
    if (this.disposed) {
      throw new Error("MCP connector manager has been shut down.");
    }

    const existingConn = this.active.get(id);
    if (existingConn) {
      this.touchConnection(existingConn);
      return existingConn;
    }

    const inflight = this.inFlightConnects.get(id);
    if (inflight) {
      return inflight;
    }

    const connectEpoch = this.getEpoch(id);
    const connectPromise = (async (): Promise<ActiveConnection> => {
      const record = await this.store.get(id);
      if (!record) {
        throw new Error(`MCP connector '${id}' not found.`);
      }
      const { secrets, needsReencrypt } = readSecretsWithMigrationStatus(
        record,
        this.secretKey,
      );
      if (needsReencrypt) {
        await this.store
          .upsert(writeSecretsToRecord(record, secrets, this.secretKey))
          .catch(() => {});
      }
      const hasClientSecret = Boolean(
        secrets.oauthClientInfo &&
          "client_secret" in secrets.oauthClientInfo &&
          secrets.oauthClientInfo.client_secret,
      );
      const preset = findPresetOption(record.providerId, record.presetId);
      const authProvider =
        record.authMode === "oauth"
          ? createPersistedOAuthProvider({
              connectorId: record.id,
              providerId: record.providerId,
              redirectUri: process.env.API_PUBLIC_URL?.trim()
                ? new URL(
                    "/api/connectors/oauth/callback",
                    process.env.API_PUBLIC_URL.trim(),
                  ).toString()
                : `http://localhost:${process.env.PORT ?? "4000"}/api/connectors/oauth/callback`,
              oauthScope:
                normalizeOAuthScopeString(record.oauthScopes) ??
                normalizeOAuthScopeString(preset?.defaultOAuthScopes),
              hasClientSecret,
              preserveStaticClientInfo:
                hasClientSecret || Boolean(preset?.requiresOAuthClientCredentials),
              store: this.store,
              secretKey: this.secretKey,
            })
          : undefined;

      const effectiveFetch =
        record.authMode === "oauth"
          ? createSlackCompatibleOAuthFetch(this.fetchFn)
          : this.fetchFn;

      try {
        const opened = await this.openClient({
          record,
          secrets,
          authProvider,
          fetchFn: effectiveFetch,
          connectTimeoutMs:
            record.transport === "stdio"
              ? this.stdioConnectTimeoutMs
              : this.connectTimeoutMs,
          signal,
          onClose: () => {
            void this.closeActiveConnection(id);
          },
        });

        // Guard against delete/update/dispose race during connect handshake.
        if (this.disposed || this.getEpoch(id) !== connectEpoch) {
          await opened.close().catch(() => {});
          throw new Error("Connector was modified or shut down while connecting.");
        }

        this.evictLruIfNeeded(id);

        const activeConn: ActiveConnection = {
          connectorId: id,
          client: opened.client,
          close: opened.close,
          idleTimer: null,
          lastUsedAt: Date.now(),
          inFlightCalls: 0,
        };
        this.active.set(id, activeConn);
        this.scheduleIdleTimer(activeConn);
        return activeConn;
      } catch (error) {
        const isAuthError =
          error instanceof McpReauthRequiredError ||
          (error instanceof Error &&
            (error.name === "UnauthorizedError" ||
              error.message.toLowerCase().includes("unauthorized") ||
              error.message.includes("401")));
        const clientSecret =
          secrets.oauthClientInfo && "client_secret" in secrets.oauthClientInfo
            ? secrets.oauthClientInfo.client_secret
            : undefined;
        const scrubbed = scrubMcpSecret(
          error instanceof Error ? error.message : "Failed to connect MCP server.",
          [secrets.bearerToken, clientSecret, ...Object.values(secrets.env ?? {})],
        );
        await this.markRecordStatus(
          id,
          isAuthError ? "requires_auth" : "error",
          { lastError: scrubbed },
        ).catch(() => {});
        throw new Error(scrubbed, { cause: error });
      }
    })();

    this.inFlightConnects.set(id, connectPromise);
    try {
      return await connectPromise;
    } finally {
      if (this.inFlightConnects.get(id) === connectPromise) {
        this.inFlightConnects.delete(id);
      }
    }
  }

  /**
   * Connects (reusing active transport if open), enumerates available MCP tools,
   * persists updated metadata in store, and returns public connector state.
   */
  async refreshConnector(
    id: string,
    signal?: AbortSignal,
  ): Promise<McpConnectionPublic> {
    const record = await this.store.get(id);
    if (!record) {
      throw new Error(`MCP connector '${id}' not found.`);
    }

    const conn = await this.ensureConnected(id, signal);
    const usedNames = new Set<string>();
    const discovered: McpToolInfo[] = [];

    let cursor: string | undefined;
    for (let page = 0; page < MAX_TOOL_PAGES; page++) {
      const { signal: pageSignal, cleanup } = createTimeoutSignal(
        this.callTimeoutMs,
        signal,
      );
      try {
        const response = await conn.client.listTools(
          cursor ? { cursor } : undefined,
          { signal: pageSignal },
        );
        for (const tool of response.tools) {
          if (discovered.length >= MAX_TOOLS_PER_CONNECTOR) {
            break;
          }
          discovered.push({
            name: tool.name,
            publicName: publicMcpToolName(record.slug, tool.name, usedNames),
            ...(tool.annotations?.title
              ? { title: tool.annotations.title }
              : {}),
            ...(tool.description ? { description: tool.description } : {}),
            ...(tool.inputSchema
              ? { inputSchema: tool.inputSchema as Record<string, unknown> }
              : {}),
          });
        }
        cursor =
          typeof response.nextCursor === "string" && response.nextCursor.length > 0
            ? response.nextCursor
            : undefined;
        if (!cursor || discovered.length >= MAX_TOOLS_PER_CONNECTOR) {
          break;
        }
      } finally {
        cleanup();
      }
    }

    this.touchConnection(conn);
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
    const executeAttempt = async () => {
      const conn = await this.ensureConnected(connectorId, signal);
      conn.inFlightCalls += 1;
      const { signal: callSignal, cleanup } = createTimeoutSignal(
        this.callTimeoutMs,
        signal,
      );
      try {
        const result = await conn.client.callTool(
          { name: toolName, arguments: args },
          undefined,
          { signal: callSignal },
        );
        return {
          content:
            "structuredContent" in result && result.structuredContent !== undefined
              ? {
                  content: "content" in result ? result.content : undefined,
                  structuredContent: result.structuredContent,
                }
              : "content" in result
                ? result.content
                : result,
          isError: "isError" in result ? Boolean(result.isError) : false,
        };
      } finally {
        cleanup();
        conn.inFlightCalls = Math.max(0, conn.inFlightCalls - 1);
        this.touchConnection(conn);
      }
    };

    try {
      return await executeAttempt();
    } catch (error) {
      // Retry once cleanly if an idle HTTP/stdio session dropped server-side
      const cancelled = signal?.aborted;
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      const transientClose =
        !cancelled &&
        (message.includes("closed") ||
          message.includes("not connected") ||
          message.includes("eof"));

      if (transientClose) {
        await this.closeActiveConnection(connectorId);
        return executeAttempt();
      }
      throw error;
    }
  }

  get activeConnectionCount(): number {
    return this.active.size;
  }

  async disposeAll(): Promise<void> {
    this.disposed = true;
    this.oauthStates.dispose();

    for (const id of this.active.keys()) {
      this.nextEpoch(id);
    }

    await Promise.allSettled(Array.from(this.inFlightConnects.values()));
    await Promise.allSettled(
      Array.from(this.active.keys()).map((id) => this.closeActiveConnection(id)),
    );
    await this.store.flush?.();
  }
}
