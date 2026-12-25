import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
  McpProviderId,
} from "@satyaki/types";
import type {
  IntegrationRegistrar,
  IntegrationRegistration,
  McpIntegration,
  OAuthFetchAdapter,
  OutputCompactorHook,
  StdioEnvPrepareHook,
} from "./core/types.js";
import { ashbyIntegration } from "./integrations/ashby/index.js";
import { customIntegration } from "./integrations/custom/index.js";
import { figmaIntegration } from "./integrations/figma/index.js";
import { firecrawlIntegration } from "./integrations/firecrawl/index.js";
import { githubIntegration } from "./integrations/github/index.js";
import { himalayasIntegration } from "./integrations/himalayas/index.js";
import { linearIntegration } from "./integrations/linear/index.js";
import { mongodbIntegration } from "./integrations/mongodb/index.js";
import { notionIntegration } from "./integrations/notion/index.js";
import { postgresIntegration } from "./integrations/postgres/index.js";
import { slackIntegration } from "./integrations/slack/index.js";
import { vercelIntegration } from "./integrations/vercel/index.js";

export const ALL_INTEGRATIONS: readonly McpIntegration[] = [
  mongodbIntegration,
  postgresIntegration,
  notionIntegration,
  linearIntegration,
  slackIntegration,
  figmaIntegration,
  githubIntegration,
  firecrawlIntegration,
  himalayasIntegration,
  ashbyIntegration,
  vercelIntegration,
  customIntegration,
];

export interface RegisteredIntegrationsSnapshot {
  catalog: readonly McpConnectorCatalogItem[];
  catalogByProvider?: ReadonlyMap<McpProviderId, McpConnectorCatalogItem>;
  oauthFetchAdapters: ReadonlyMap<McpProviderId, OAuthFetchAdapter>;
  stdioEnvHooks: ReadonlyMap<McpProviderId, readonly StdioEnvPrepareHook[]>;
  outputCompactors: ReadonlyMap<McpProviderId, OutputCompactorHook>;
}

export function buildIntegrationRegistry(
  integrations: readonly McpIntegration[] = ALL_INTEGRATIONS,
): RegisteredIntegrationsSnapshot {
  const catalogByProvider = new Map<McpProviderId, McpConnectorCatalogItem>();
  const oauthFetchAdapters = new Map<McpProviderId, OAuthFetchAdapter>();
  const stdioEnvHooks = new Map<McpProviderId, StdioEnvPrepareHook[]>();
  const outputCompactors = new Map<McpProviderId, OutputCompactorHook>();

  const registrar: IntegrationRegistrar = {
    registerIntegration(providerId: McpProviderId, reg: IntegrationRegistration) {
      const existing = catalogByProvider.get(providerId);
      const addedPresets = reg.presets ?? [];
      if (existing) {
        existing.presets = [...existing.presets, ...addedPresets];
      } else if (reg.catalogItem) {
        catalogByProvider.set(providerId, {
          ...reg.catalogItem,
          presets: [...addedPresets],
        });
      }

      if (reg.adaptOAuthFetch) {
        oauthFetchAdapters.set(providerId, reg.adaptOAuthFetch);
      }
      if (reg.prepareStdioEnv) {
        const current = stdioEnvHooks.get(providerId) ?? [];
        current.push(reg.prepareStdioEnv);
        stdioEnvHooks.set(providerId, current);
      }
      if (reg.compactToolOutput) {
        outputCompactors.set(providerId, reg.compactToolOutput);
      }
    },
  };

  for (const integration of integrations) {
    if (integration.isEnabled()) {
      integration.register(registrar);
    }
  }

  return {
    catalog: Array.from(catalogByProvider.values()),
    catalogByProvider,
    oauthFetchAdapters,
    stdioEnvHooks,
    outputCompactors,
  };
}

export const DEFAULT_REGISTRY = buildIntegrationRegistry();

export const MCP_CONNECTOR_CATALOG: readonly McpConnectorCatalogItem[] =
  DEFAULT_REGISTRY.catalog;

export function getCatalogItem(
  providerId: McpProviderId,
  registry: RegisteredIntegrationsSnapshot = DEFAULT_REGISTRY,
): McpConnectorCatalogItem {
  const item =
    registry.catalogByProvider?.get(providerId) ??
    registry.catalog.find((entry) => entry.providerId === providerId);
  if (!item) {
    throw new Error(`Unknown MCP provider: ${providerId}`);
  }
  return item;
}

export function findPresetOption(
  providerId: McpProviderId,
  presetId?: string,
  registry: RegisteredIntegrationsSnapshot = DEFAULT_REGISTRY,
): McpConnectorPresetOption | undefined {
  const item = getCatalogItem(providerId, registry);
  if (!presetId) {
    return item.presets[0];
  }
  return item.presets.find((preset) => preset.id === presetId);
}

export function getOAuthFetchAdapter(
  providerId: McpProviderId,
  registry: RegisteredIntegrationsSnapshot = DEFAULT_REGISTRY,
): OAuthFetchAdapter | undefined {
  return registry.oauthFetchAdapters.get(providerId);
}

export function getStdioEnvHooks(
  providerId: McpProviderId,
  registry: RegisteredIntegrationsSnapshot = DEFAULT_REGISTRY,
): readonly StdioEnvPrepareHook[] {
  return registry.stdioEnvHooks.get(providerId) ?? [];
}

export function getOutputCompactor(
  providerId: McpProviderId,
  registry: RegisteredIntegrationsSnapshot = DEFAULT_REGISTRY,
): OutputCompactorHook | undefined {
  return registry.outputCompactors.get(providerId);
}
