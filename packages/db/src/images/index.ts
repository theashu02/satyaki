import path from "node:path";
import { createDb } from "../client.js";
import {
  resolveDatabaseBackendFromEnv,
  resolveRepoRoot,
} from "../shared/env.js";
import { DrizzleImageCatalog } from "./drizzle-repository.js";
import { MongoImageCatalog } from "./mongo-repository.js";
import { SqliteImageCatalog } from "./sqlite-repository.js";

export type { ImageCatalogStore } from "./repository.js";
export { DrizzleImageCatalog, MongoImageCatalog, SqliteImageCatalog };
export {
  createImageChatStoreFromEnv,
  DUMMY_IMAGE_USER_ID,
  MemoryImageChatStore,
  MongoImageChatStore,
  type AppendImageChatOptions,
  type ImageChatImageRef,
  type ImageChatMessage,
  type ImageChatSession,
  type ImageChatStore,
  type ImageChatSummary,
} from "./chat-store.js";
export {
  createImageTemplateStoreFromEnv,
  MemoryImageTemplateStore,
  MongoImageTemplateStore,
  type ImageTemplateStore,
} from "./template-store.js";

export function createImageCatalogFromEnv() {
  const backend = resolveDatabaseBackendFromEnv();
  if (backend.kind === "mongo") {
    return new MongoImageCatalog(backend.uri, backend.dbName);
  }
  if (backend.kind === "postgres") {
    return new DrizzleImageCatalog(createDb(backend.databaseUrl));
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Image history requires MONGODB_URI or DATABASE_URL in production.");
  }
  const filename =
    process.env.IMAGE_SQLITE_PATH?.trim() ||
    path.join(resolveRepoRoot(), ".data", "generated-images.sqlite");
  return new SqliteImageCatalog(path.resolve(filename));
}
