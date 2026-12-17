import { createCatalogIntegration } from "../../core/integration.js";
import { FIRECRAWL_CATALOG_ITEM, FIRECRAWL_PRESETS } from "./catalog.js";

export const firecrawlIntegration = createCatalogIntegration({
  id: "firecrawl",
  name: "Firecrawl",
  providerId: "firecrawl",
  catalogItem: FIRECRAWL_CATALOG_ITEM,
  presets: FIRECRAWL_PRESETS,
});
