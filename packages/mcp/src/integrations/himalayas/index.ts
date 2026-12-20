import { createCatalogIntegration } from "../../core/integration.js";
import { HIMALAYAS_CATALOG_ITEM, HIMALAYAS_PRESETS } from "./catalog.js";

export const himalayasIntegration = createCatalogIntegration({
  id: "himalayas",
  name: "Himalayas",
  providerId: "himalayas",
  catalogItem: HIMALAYAS_CATALOG_ITEM,
  presets: HIMALAYAS_PRESETS,
});
