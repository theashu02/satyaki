import { MongoClient, type Db } from "mongodb";

interface SharedMongoEntry {
  client: MongoClient;
  connectPromise: Promise<MongoClient> | null;
  refs: number;
}

const sharedClients = new Map<string, SharedMongoEntry>();

/**
 * Acquires a reference to a shared, single-flight MongoClient pool per URI so
 * document, image, and MCP repositories reuse one connection pool per process.
 */
export function acquireSharedMongoClient(uri: string): {
  getClient(): Promise<MongoClient>;
  getDb(dbName: string): Promise<Db>;
  release(): Promise<void>;
} {
  let entry = sharedClients.get(uri);
  if (!entry) {
    entry = {
      client: new MongoClient(uri, {
        maxPoolSize: 20,
        serverSelectionTimeoutMS: 5_000,
      }),
      connectPromise: null,
      refs: 0,
    };
    sharedClients.set(uri, entry);
  }
  entry.refs += 1;

  let released = false;
  const activeEntry = entry;

  const getClient = async (): Promise<MongoClient> => {
    if (!activeEntry.connectPromise) {
      activeEntry.connectPromise = activeEntry.client
        .connect()
        .then(() => activeEntry.client)
        .catch((error) => {
          activeEntry.connectPromise = null;
          throw error;
        });
    }
    return activeEntry.connectPromise;
  };

  return {
    getClient,
    async getDb(dbName: string): Promise<Db> {
      const connected = await getClient();
      return connected.db(dbName);
    },
    async release(): Promise<void> {
      if (released) return;
      released = true;
      activeEntry.refs = Math.max(0, activeEntry.refs - 1);
      if (activeEntry.refs === 0 && sharedClients.get(uri) === activeEntry) {
        sharedClients.delete(uri);
        activeEntry.connectPromise = null;
        await activeEntry.client.close();
      }
    },
  };
}
