import { createDb } from "../client.js";
import { resolveDatabaseBackendFromEnv } from "../shared/env.js";
import {
  DrizzleMcpConnectionStore,
  type StoredMcpConnectorRecord,
} from "./drizzle-store.js";
import { MongoMcpConnectionStore } from "./mongo-store.js";

export {
  DrizzleMcpConnectionStore,
  type StoredMcpConnectorRecord,
} from "./drizzle-store.js";
export { MongoMcpConnectionStore } from "./mongo-store.js";

export type DbMcpConnectionStore<
  TRecord extends StoredMcpConnectorRecord = StoredMcpConnectorRecord,
> = DrizzleMcpConnectionStore<TRecord> | MongoMcpConnectionStore<TRecord>;

/**
 * Returns a stateless DB-backed MCP connector store when MONGODB_URI or DATABASE_URL
 * is configured, or null in local dev when no database is configured.
 */
export function createDbMcpConnectionStoreFromEnv<
  TRecord extends StoredMcpConnectorRecord = StoredMcpConnectorRecord,
>(): DbMcpConnectionStore<TRecord> | null {
  const backend = resolveDatabaseBackendFromEnv();
  if (backend.kind === "mongo") {
    return new MongoMcpConnectionStore<TRecord>(backend.uri, backend.dbName);
  }
  if (backend.kind === "postgres") {
    return new DrizzleMcpConnectionStore<TRecord>(createDb(backend.databaseUrl));
  }
  return null;
}
