import { createCatalogIntegration } from "../../core/integration.js";
import { VERCEL_CATALOG_ITEM, VERCEL_PRESETS } from "./catalog.js";

export const vercelIntegration = createCatalogIntegration({
  id: "vercel",
  name: "Vercel",
  providerId: "vercel",
  catalogItem: VERCEL_CATALOG_ITEM,
  presets: VERCEL_PRESETS,
});
