import { createCatalogIntegration } from "../../core/integration.js";
import { createSlackCompatibleOAuthFetch } from "./client.js";
import { SLACK_CATALOG_ITEM, SLACK_PRESETS } from "./catalog.js";

export { createSlackCompatibleOAuthFetch } from "./client.js";

export const slackIntegration = createCatalogIntegration({
  id: "slack",
  name: "Slack (Official)",
  providerId: "slack",
  catalogItem: SLACK_CATALOG_ITEM,
  presets: SLACK_PRESETS,
  adaptOAuthFetch: createSlackCompatibleOAuthFetch,
});
