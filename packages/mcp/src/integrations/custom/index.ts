import { createCatalogIntegration } from "../../core/integration.js";
import { CUSTOM_CATALOG_ITEM, CUSTOM_PRESETS } from "./catalog.js";

export const customIntegration = createCatalogIntegration({
  id: "custom",
  name: "Custom MCP",
  providerId: "custom",
  catalogItem: CUSTOM_CATALOG_ITEM,
  presets: CUSTOM_PRESETS,
});
