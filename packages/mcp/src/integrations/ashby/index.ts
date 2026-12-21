import { createCatalogIntegration } from "../../core/integration.js";
import { ASHBY_CATALOG_ITEM, ASHBY_PRESETS } from "./catalog.js";

export const ashbyIntegration = createCatalogIntegration({
  id: "ashby",
  name: "Ashby",
  providerId: "ashby",
  catalogItem: ASHBY_CATALOG_ITEM,
  presets: ASHBY_PRESETS,
});
