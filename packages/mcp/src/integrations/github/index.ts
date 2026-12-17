import { createCatalogIntegration } from "../../core/integration.js";
import { compactGitHubToolOutput } from "./client.js";
import { GITHUB_CATALOG_ITEM, GITHUB_PRESETS } from "./catalog.js";

export const githubIntegration = createCatalogIntegration({
  id: "github",
  name: "GitHub (Official)",
  providerId: "github",
  catalogItem: GITHUB_CATALOG_ITEM,
  presets: GITHUB_PRESETS,
  compactToolOutput: compactGitHubToolOutput,
});
