import { createCatalogIntegration } from "../../core/integration.js";
import { POSTGRES_CATALOG_ITEM, POSTGRES_PRESETS } from "./catalog.js";

export const postgresIntegration = createCatalogIntegration({
  id: "postgres",
  name: "PostgreSQL",
  providerId: "database",
  catalogItem: POSTGRES_CATALOG_ITEM,
  presets: POSTGRES_PRESETS,
});
