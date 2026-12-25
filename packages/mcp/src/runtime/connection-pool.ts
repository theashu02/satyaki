import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { OpenMcpClientResult } from "../core/types.js";

export interface ActiveConnection {
  connectorId: string;
  client: Client;
  close: () => Promise<void>;
  idleTimer: ReturnType<typeof setTimeout> | null;
  inFlightCalls: number;
}

interface ConnectionPoolOptions {
  maxConnections?: number;
  idleTtlMs?: number;
  openConnection: (
    id: string,
    signal: AbortSignal | undefined,
    onClose: () => void,
  ) => Promise<OpenMcpClientResult>;
  onConnectionError: (id: string, error: unknown) => Promise<void>;
}

/** Owns connection reuse, eviction, invalidation, and shutdown. */
export class McpConnectionPool {
  private readonly active = new Map<string, ActiveConnection>();
  private readonly inFlightConnects = new Map<
    string,
    Promise<ActiveConnection>
  >();
  private readonly pendingCloses = new Set<Promise<void>>();
  private readonly epochs = new Map<string, number>();
  private readonly maxConnections: number;
  private readonly idleTtlMs: number;
  private disposed = false;

  constructor(private readonly options: ConnectionPoolOptions) {
    this.maxConnections = Math.max(1, options.maxConnections ?? 16);
    this.idleTtlMs = Math.max(100, options.idleTtlMs ?? 5 * 60 * 1000);
  }

  assertOpen(): void {
    if (this.disposed)
      throw new Error("MCP connector manager has been shut down.");
  }

  async invalidate(id: string, prune = false): Promise<void> {
    this.nextEpoch(id);
    await this.closeActiveConnection(id);
    if (prune && !this.inFlightConnects.has(id)) {
      this.epochs.delete(id);
    }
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
    if (this.disposed || this.active.get(conn.connectorId) !== conn) return;

    conn.idleTimer = setTimeout(() => {
      if (conn.inFlightCalls > 0) {
        this.scheduleIdleTimer(conn);
        return;
      }
      void this.closeActiveConnection(conn.connectorId);
    }, this.idleTtlMs);
    conn.idleTimer.unref?.();
  }

  touchConnection(conn: ActiveConnection): void {
    if (this.active.get(conn.connectorId) === conn) {
      this.active.delete(conn.connectorId);
      this.active.set(conn.connectorId, conn);
    }
    this.scheduleIdleTimer(conn);
  }

  async closeActiveConnection(id: string): Promise<void> {
    const conn = this.active.get(id);
    if (!conn) return;
    this.active.delete(id);
    if (conn.idleTimer) {
      clearTimeout(conn.idleTimer);
      conn.idleTimer = null;
    }
    const closing = conn.close().catch(() => {});
    this.pendingCloses.add(closing);
    try {
      await closing;
    } finally {
      this.pendingCloses.delete(closing);
    }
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

  async ensureConnected(
    id: string,
    signal?: AbortSignal,
  ): Promise<ActiveConnection> {
    this.assertOpen();

    const existingConn = this.active.get(id);
    if (existingConn) {
      this.touchConnection(existingConn);
      return existingConn;
    }

    const inflight = this.inFlightConnects.get(id);
    if (inflight) return inflight;

    const connectEpoch = this.getEpoch(id);
    const connectPromise = this.openPooledConnection(id, connectEpoch, signal);

    this.inFlightConnects.set(id, connectPromise);
    try {
      return await connectPromise;
    } finally {
      if (this.inFlightConnects.get(id) === connectPromise) {
        this.inFlightConnects.delete(id);
      }
    }
  }

  private async openPooledConnection(
    id: string,
    connectEpoch: number,
    signal?: AbortSignal,
  ): Promise<ActiveConnection> {
    let opened: OpenMcpClientResult;
    try {
      opened = await this.options.openConnection(id, signal, () => {
        void this.closeActiveConnection(id);
      });
    } catch (error) {
      if (!this.disposed && this.getEpoch(id) === connectEpoch) {
        await this.options.onConnectionError(id, error).catch(() => {});
      }
      throw error;
    }

    if (this.disposed || this.getEpoch(id) !== connectEpoch) {
      await opened.close().catch(() => {});
      throw new Error(
        "Connector was modified or shut down while connecting.",
      );
    }

    this.evictLruIfNeeded(id);
    const activeConn: ActiveConnection = {
      connectorId: id,
      client: opened.client,
      close: opened.close,
      idleTimer: null,
      inFlightCalls: 0,
    };
    this.active.set(id, activeConn);
    this.scheduleIdleTimer(activeConn);
    return activeConn;
  }

  async useConnection<T>(
    id: string,
    signal: AbortSignal | undefined,
    operation: (client: Client) => Promise<T>,
  ): Promise<T> {
    const connection = await this.ensureConnected(id, signal);
    connection.inFlightCalls++;
    try {
      return await operation(connection.client);
    } finally {
      connection.inFlightCalls = Math.max(0, connection.inFlightCalls - 1);
      this.touchConnection(connection);
    }
  }

  get size(): number {
    return this.active.size;
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    for (const id of this.active.keys()) this.nextEpoch(id);
    await Promise.allSettled(Array.from(this.inFlightConnects.values()));
    await Promise.allSettled(
      Array.from(this.active.keys()).map((id) =>
        this.closeActiveConnection(id),
      ),
    );
    if (this.pendingCloses.size > 0) {
      await Promise.allSettled(Array.from(this.pendingCloses));
    }
    this.epochs.clear();
  }
}
