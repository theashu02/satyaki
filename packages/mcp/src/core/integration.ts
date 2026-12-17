import type { McpIntegration, IntegrationRegistration } from "./types.js";

export interface CatalogIntegrationDefinition extends IntegrationRegistration {
  id: string;
  name: string;
  providerId: McpIntegration["providerId"];
}

/** Creates an integration from catalog metadata and optional lifecycle hooks. */
export function createCatalogIntegration(
  definition: CatalogIntegrationDefinition,
): McpIntegration {
  const { id, name, providerId, ...registration } = definition;
  return {
    id,
    name,
    providerId,
    isEnabled: () => true,
    register(registrar) {
      registrar.registerIntegration(providerId, registration);
    },
  };
}
