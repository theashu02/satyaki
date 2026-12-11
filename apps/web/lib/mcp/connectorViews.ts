import type {
  McpAuthMode,
  McpConnectionPublic,
  McpConnectorCatalogItem,
  McpProviderId,
} from "@satyaki/types";

export interface McpStatusPresentation {
  label: string;
  dotClass: string;
  badgeTone: string;
}

export function getConnectorStatusPresentation(
  status: McpConnectionPublic["status"],
): McpStatusPresentation {
  switch (status) {
    case "connected":
      return {
        label: "Connected",
        dotClass: "bg-emerald-500",
        badgeTone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-500",
      };
    case "requires_auth":
      return {
        label: "Auth needed",
        dotClass: "bg-amber-500",
        badgeTone: "border-amber-500/30 bg-amber-500/10 text-amber-500",
      };
    case "connecting":
      return {
        label: "Connecting",
        dotClass: "bg-gemini-accent animate-pulse motion-reduce:animate-none",
        badgeTone: "border-gemini-accent/30 bg-gemini-accent/10 text-gemini-accent",
      };
    case "error":
      return {
        label: "Error",
        dotClass: "bg-destructive",
        badgeTone: "border-destructive/30 bg-destructive/10 text-destructive",
      };
    case "disconnected":
      return {
        label: "Ready",
        dotClass: "bg-gemini-text-subtle",
        badgeTone: "border-gemini-border bg-gemini-surface text-gemini-text-muted",
      };
  }
}

export function formatAuthModeLabel(authMode: McpAuthMode): string {
  switch (authMode) {
    case "oauth":
      return "OAuth";
    case "token":
      return "Token";
    case "headers":
      return "Headers";
    case "stdio":
      return "Local";
  }
}

export interface PartitionedMcpCatalog {
  unconnectedCatalog: McpConnectorCatalogItem[];
  connectedCatalog: McpConnectorCatalogItem[];
  connectedCountByProvider: ReadonlyMap<McpProviderId, number>;
}

/**
 * Splits catalog providers into those without any configured connection yet
 * vs. those already configured, so users can immediately see remaining
 * unconnected MCPs even when multiple connectors are active.
 */
export function partitionMcpCatalog(
  catalog: readonly McpConnectorCatalogItem[],
  connectors: readonly McpConnectionPublic[],
): PartitionedMcpCatalog {
  const connectedCountByProvider = new Map<McpProviderId, number>();
  for (const connector of connectors) {
    connectedCountByProvider.set(
      connector.providerId,
      (connectedCountByProvider.get(connector.providerId) ?? 0) + 1,
    );
  }

  const unconnectedCatalog: McpConnectorCatalogItem[] = [];
  const connectedCatalog: McpConnectorCatalogItem[] = [];

  for (const item of catalog) {
    if ((connectedCountByProvider.get(item.providerId) ?? 0) > 0) {
      connectedCatalog.push(item);
    } else {
      unconnectedCatalog.push(item);
    }
  }

  return {
    unconnectedCatalog,
    connectedCatalog,
    connectedCountByProvider,
  };
}
