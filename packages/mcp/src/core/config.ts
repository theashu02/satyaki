import { resolve } from "node:path";
import type { OAuthClientInformationMixed } from "@modelcontextprotocol/sdk/shared/auth.js";
import type { McpProviderId } from "@satyaki/types";

function readEnv(key: string): string | undefined {
  return Bun.env[key] ?? process.env[key];
}

export interface McpRuntimeEnvFlags {
  nodeEnv: string | undefined;
  isProduction: boolean;
  isTest: boolean;
}

export interface McpSecurityConfig {
  allowPrivateNetwork: boolean;
  allowInsecureHttp: boolean;
  allowUnsafeStdio: boolean;
}

export function getRuntimeEnv(): McpRuntimeEnvFlags {
  const nodeEnv = readEnv("NODE_ENV")?.trim();
  return {
    nodeEnv,
    isProduction: nodeEnv === "production",
    isTest: nodeEnv === "test",
  };
}

export function getSecurityConfig(): McpSecurityConfig {
  return {
    allowPrivateNetwork: readEnv("MCP_ALLOW_PRIVATE_NETWORK") === "true",
    allowInsecureHttp: readEnv("MCP_ALLOW_INSECURE_HTTP") === "true",
    allowUnsafeStdio: readEnv("MCP_ALLOW_UNSAFE_STDIO") === "true",
  };
}

export function getConfiguredEncryptionKey(
  explicitKey?: string,
): string | undefined {
  const key = explicitKey?.trim() || readEnv("MCP_ENCRYPTION_KEY")?.trim();
  return key || undefined;
}

export function resolveMcpStorePath(explicitPath?: string): string {
  if (explicitPath) return explicitPath;
  const fromEnv = readEnv("MCP_STORE_PATH")?.trim();
  return fromEnv || resolve(process.cwd(), ".satyaki", "mcp-connectors.json");
}

export function getDefaultOAuthCallbackUri(): string {
  const publicUrl = readEnv("API_PUBLIC_URL")?.trim();
  if (publicUrl) {
    return new URL("/api/connectors/oauth/callback", publicUrl).toString();
  }
  const port = readEnv("PORT")?.trim() || "4000";
  return `http://localhost:${port}/api/connectors/oauth/callback`;
}

function normalizeHttpsMetadataUrl(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" && parsed.pathname !== "/") {
      return parsed.toString();
    }
  } catch {
    // Ignore malformed metadata URLs and fall back to DCR/static credentials
  }
  return undefined;
}

export function getOAuthClientMetadataUrl(): string | undefined {
  const explicit = normalizeHttpsMetadataUrl(
    readEnv("MCP_OAUTH_CLIENT_METADATA_URL"),
  );
  if (explicit) {
    return explicit;
  }
  const publicUrl = readEnv("API_PUBLIC_URL")?.trim();
  if (!publicUrl) {
    return undefined;
  }
  try {
    const parsed = new URL(publicUrl);
    if (parsed.protocol === "https:") {
      return new URL(
        "/api/connectors/oauth/client-metadata.json",
        parsed.origin,
      ).toString();
    }
  } catch {
    // Ignore invalid API_PUBLIC_URL
  }
  return undefined;
}

export function getPreconfiguredOAuthClientInfo(
  providerId: McpProviderId,
): OAuthClientInformationMixed | undefined {
  const upper = providerId.toUpperCase();
  const clientId = readEnv(`MCP_${upper}_OAUTH_CLIENT_ID`)?.trim();
  if (!clientId) {
    return undefined;
  }
  const clientSecret = readEnv(`MCP_${upper}_OAUTH_CLIENT_SECRET`)?.trim();
  return {
    client_id: clientId,
    ...(clientSecret ? { client_secret: clientSecret } : {}),
  };
}
