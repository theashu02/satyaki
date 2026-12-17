import { createCatalogIntegration } from "../../core/integration.js";
import { FIGMA_CATALOG_ITEM, FIGMA_PRESETS } from "./catalog.js";

export const figmaIntegration = createCatalogIntegration({
  id: "figma",
  name: "Figma (Official)",
  providerId: "figma",
  catalogItem: FIGMA_CATALOG_ITEM,
  presets: FIGMA_PRESETS,
});
