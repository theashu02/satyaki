import { Memory } from "@mastra/memory";
import { MongoDBStore } from "@mastra/mongodb";
import { env, requireEnvKey } from "../config/env";
import { withLogging } from "../logger";

let store: MongoDBStore | null = null;
let memory: Memory | null = null;

export function getMongoStore(): MongoDBStore {
  if (!store) {
    store = new MongoDBStore({
      id: "ai-backend-mongo",
      uri: requireEnvKey("MONGODB_URI"),
      dbName: env.MONGODB_DB_NAME,
    });
  }
  return store;
}

export function getMemory(): Memory {
  if (!memory) {
    memory = new Memory({
      storage: getMongoStore(),
      options: {
        messageHistory: { maxTokens: 8000 },
        generateTitle: true,
      },
    });
  }
  return memory;
}

export const initMongo = withLogging(
  "db.mongo.init",
  async (): Promise<void> => {
    await getMongoStore().init();
  },
  () => ({ dbName: env.MONGODB_DB_NAME }),
);

export const closeMongo = withLogging("db.mongo.close", async (): Promise<void> => {
  if (!store) return;
  await store.close();
  store = null;
  memory = null;
});
