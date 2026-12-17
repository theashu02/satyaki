import { createCatalogIntegration } from "../../core/integration.js";
import {
  prepareMongoStdioEnv,
  resolveMongoSrvConnectionString,
} from "./client.js";
import { MONGODB_CATALOG_ITEM, MONGODB_PRESETS } from "./catalog.js";

export { resolveMongoSrvConnectionString };
export type { MongoSrvOptions, MongoStdioEnv } from "./types.js";

export const mongodbIntegration = createCatalogIntegration({
  id: "mongodb",
  name: "MongoDB",
  providerId: "database",
  catalogItem: MONGODB_CATALOG_ITEM,
  presets: MONGODB_PRESETS,
  prepareStdioEnv: prepareMongoStdioEnv,
});
