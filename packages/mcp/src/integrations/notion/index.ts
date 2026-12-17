import { createCatalogIntegration } from "../../core/integration.js";
import { NOTION_CATALOG_ITEM, NOTION_PRESETS } from "./catalog.js";

export const notionIntegration = createCatalogIntegration({
  id: "notion",
  name: "Notion",
  providerId: "notion",
  catalogItem: NOTION_CATALOG_ITEM,
  presets: NOTION_PRESETS,
});
