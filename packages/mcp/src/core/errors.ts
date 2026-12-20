import { scrubMcpSecret } from "./redact.js";
import type { McpSecretData } from "./types.js";

export class McpReauthRequiredError extends Error {
  constructor(
    message = "MCP connector requires OAuth authorization.",
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "McpReauthRequiredError";
  }
}

export class McpSecurityError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "McpSecurityError";
  }
}

export class McpConfigurationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "McpConfigurationError";
  }
}

export function extractErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function getOAuthClientSecret(secrets: McpSecretData): string | undefined {
  return secrets.oauthClientInfo && "client_secret" in secrets.oauthClientInfo
    ? secrets.oauthClientInfo.client_secret
    : undefined;
}

export function collectSecretStrings(secrets: McpSecretData): Array<string | undefined> {
  return [
    secrets.bearerToken,
    getOAuthClientSecret(secrets),
    ...Object.values(secrets.headers ?? {}),
    ...Object.values(secrets.env ?? {}),
    secrets.oauthTokens?.access_token,
    secrets.oauthTokens?.refresh_token,
  ];
}

export function toScrubbedError(
  error: unknown,
  fallback: string,
  extraSecrets: readonly (string | undefined)[] = [],
): Error {
  const cleaned = scrubMcpSecret(extractErrorMessage(error, fallback), extraSecrets);
  return new Error(cleaned, { cause: error });
}

export function isAuthFailureError(error: unknown): boolean {
  if (error instanceof McpReauthRequiredError) {
    return true;
  }
  if (!(error instanceof Error)) {
    return false;
  }
  const msg = error.message.toLowerCase();
  return (
    error.name === "UnauthorizedError" ||
    msg.includes("unauthorized") ||
    msg.includes("authentication required") ||
    error.message.includes("401")
  );
}
