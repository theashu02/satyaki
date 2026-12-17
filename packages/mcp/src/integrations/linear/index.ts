import { createCatalogIntegration } from "../../core/integration.js";
import { LINEAR_CATALOG_ITEM, LINEAR_PRESETS } from "./catalog.js";

export const linearIntegration = createCatalogIntegration({
  id: "linear",
  name: "Linear",
  providerId: "linear",
  catalogItem: LINEAR_CATALOG_ITEM,
  presets: LINEAR_PRESETS,
});
