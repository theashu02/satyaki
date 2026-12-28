import type {
  McpConnectionPublic,
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
  McpProviderId,
} from "@satyaki/types";
import type { CreateConnectorPayload } from "../api/connectors/types";
import { parseHeadersText } from "./headersParser";

export interface McpStatusPresentation {
  label: string;
  dotClass: string;
}

const STATUS_PRESENTATION: Record<McpConnectionPublic["status"], McpStatusPresentation> = {
  connected: { label: "Connected", dotClass: "bg-emerald-500" },
  requires_auth: { label: "Auth needed", dotClass: "bg-amber-500" },
  connecting: {
    label: "Connecting",
    dotClass: "bg-gemini-accent animate-pulse motion-reduce:animate-none",
  },
  error: { label: "Error", dotClass: "bg-destructive" },
  disconnected: { label: "Ready", dotClass: "bg-gemini-text-subtle" },
};

export function getConnectorStatusPresentation(
  status: McpConnectionPublic["status"],
): McpStatusPresentation {
  return STATUS_PRESENTATION[status];
}

export function formatConnectorSubtitle(connector: McpConnectionPublic): string {
  const statusLabel = getConnectorStatusPresentation(connector.status).label;
  if (connector.toolCount > 0) {
    return `${statusLabel} · ${connector.toolCount} tool${connector.toolCount === 1 ? "" : "s"}`;
  }
  const transportLabel = connector.transport === "http" ? "Remote MCP" : "Local MCP";
  return `${statusLabel} · ${transportLabel}`;
}

export type ConnectorDirectorySectionId = "workspace" | "developer";

export interface ConnectorDirectorySection {
  id: ConnectorDirectorySectionId;
  title: string;
  items: McpConnectorCatalogItem[];
}

const CATEGORY_TO_SECTION: Record<
  McpConnectorCatalogItem["category"],
  ConnectorDirectorySectionId
> = {
  productivity: "workspace",
  communication: "workspace",
  design: "workspace",
  engineering: "developer",
  data: "developer",
  custom: "developer",
};

const SECTION_META: ReadonlyArray<{
  id: ConnectorDirectorySectionId;
  title: string;
}> = [
  { id: "workspace", title: "Workspace & Design" },
  { id: "developer", title: "Developer & Data" },
];

const MULTI_INSTANCE_PROVIDERS = new Set<McpProviderId>(["database", "custom"]);

export function groupCatalogBySections(
  catalog: readonly McpConnectorCatalogItem[],
  connectors: readonly McpConnectionPublic[],
  options?: { query?: string },
): ConnectorDirectorySection[] {
  const connectedProviders = new Set<McpProviderId>(connectors.map((c) => c.providerId));
  const normalizedQuery = options?.query?.trim().toLowerCase() ?? "";

  const buckets: Record<ConnectorDirectorySectionId, McpConnectorCatalogItem[]> = {
    workspace: [],
    developer: [],
  };

  for (const item of catalog) {
    if (connectedProviders.has(item.providerId) && !MULTI_INSTANCE_PROVIDERS.has(item.providerId)) {
      continue;
    }

    if (normalizedQuery) {
      const matches =
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.description.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery);
      if (!matches) continue;
    }

    const sectionId = CATEGORY_TO_SECTION[item.category] ?? "developer";
    buckets[sectionId].push(item);
  }

  return SECTION_META.filter((meta) => buckets[meta.id].length > 0).map((meta) => ({
    id: meta.id,
    title: meta.title,
    items: buckets[meta.id],
  }));
}

export interface SplitConnectorPresets {
  oauthPreset: McpConnectorPresetOption | null;
  nonOAuthPresets: McpConnectorPresetOption[];
}

export function splitConnectorPresets(item: McpConnectorCatalogItem): SplitConnectorPresets {
  const oauthPreset = item.presets.find((preset) => preset.authMode === "oauth") ?? null;
  const nonOAuthPresets = item.presets.filter((preset) => preset.authMode !== "oauth");
  return { oauthPreset, nonOAuthPresets };
}

export interface ConnectorSetupPayloadInput {
  catalogItem: McpConnectorCatalogItem;
  preset: McpConnectorPresetOption;
  isServerOAuthPreconfigured: boolean;
  name: string;
  url: string;
  command: string;
  args: string;
  token: string;
  oauthClientId: string;
  oauthClientSecret: string;
  oauthScopes: string;
  headers: string;
  env: Record<string, string>;
}

export type ConnectorPayloadBuildResult =
  { ok: true; payload: CreateConnectorPayload } | { ok: false; error: string };

/**
 * Validates setup form inputs and constructs the typed API create payload.
 */
export function buildConnectorCreatePayload(
  input: ConnectorSetupPayloadInput,
): ConnectorPayloadBuildResult {
  const { catalogItem, preset, isServerOAuthPreconfigured } = input;

  const filteredEnv: Record<string, string> = {};
  for (const [key, rawValue] of Object.entries(input.env)) {
    const trimmed = rawValue.trim();
    if (trimmed) filteredEnv[key] = trimmed;
  }

  if (preset.envKeys) {
    for (const spec of preset.envKeys) {
      if (spec.required && !filteredEnv[spec.key]) {
        return { ok: false, error: `${spec.label} is required.` };
      }
    }
  }

  const oauthClientId = input.oauthClientId.trim();
  const oauthClientSecret = input.oauthClientSecret.trim();
  const oauthScopes = input.oauthScopes.trim();
  const token = input.token.trim();

  if (
    preset.authMode === "oauth" &&
    preset.requiresOAuthClientCredentials &&
    !isServerOAuthPreconfigured &&
    (!oauthClientId || !oauthClientSecret)
  ) {
    return {
      ok: false,
      error: `${catalogItem.name} requires an OAuth Client ID and Client Secret.`,
    };
  }

  const parsedArgs =
    preset.transport === "stdio" ? input.args.trim().split(/\s+/).filter(Boolean) : undefined;

  const parsedHeaders = preset.authMode === "headers" ? parseHeadersText(input.headers) : undefined;

  const payload: CreateConnectorPayload = {
    providerId: catalogItem.providerId,
    presetId: preset.id,
    name: input.name.trim() || preset.label,
    transport: preset.transport,
    authMode: preset.authMode,
    ...(preset.transport === "http" ? { url: input.url.trim() } : {}),
    ...(preset.transport === "stdio" ? { command: input.command.trim(), args: parsedArgs } : {}),
    ...(preset.authMode === "token" && token ? { bearerToken: token } : {}),
    ...(preset.authMode === "oauth" && oauthClientId ? { oauthClientId } : {}),
    ...(preset.authMode === "oauth" && oauthClientSecret ? { oauthClientSecret } : {}),
    ...(preset.authMode === "oauth" && oauthScopes ? { oauthScopes } : {}),
    ...(parsedHeaders && Object.keys(parsedHeaders).length > 0 ? { headers: parsedHeaders } : {}),
    ...(Object.keys(filteredEnv).length > 0 ? { env: filteredEnv } : {}),
    enabled: true,
    testOnCreate: preset.authMode !== "oauth",
  };

  return { ok: true, payload };
}
