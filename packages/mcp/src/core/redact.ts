const URL_CREDENTIAL_PATTERN =
  /((?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis(?:s)?|amqps?|https?):\/\/)([^:\s/@]+):([^@\s/]+)@/gi;
const BEARER_PATTERN = /(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi;
const HEADER_SECRET_PATTERN =
  /((?:authorization|x-api-key|x-figma-token|api-key|apikey)\s*[:=]\s*)([^\s,;]+)/gi;
const QUERY_SECRET_PATTERN =
  /([?&](?:access_token|refresh_token|api_key|apikey|token|code|client_secret)=)([^&\s]+)/gi;
const KNOWN_TOKEN_PREFIX_PATTERN =
  /\b(?:(?:ghp|github_pat|ntn|xoxb|xoxp|lin_api|figd|sk)_|fc-)[A-Za-z0-9_-]{8,}\b/g;

/**
 * Redacts credentials, tokens, database URIs, and auth headers from error/log text.
 */
export function scrubMcpSecret(
  input: string,
  extraSecrets: readonly (string | undefined)[] = [],
): string {
  let result = input
    .replace(URL_CREDENTIAL_PATTERN, "$1[REDACTED]:[REDACTED]@")
    .replace(BEARER_PATTERN, "$1[REDACTED]")
    .replace(HEADER_SECRET_PATTERN, "$1[REDACTED]")
    .replace(QUERY_SECRET_PATTERN, "$1[REDACTED]")
    .replace(KNOWN_TOKEN_PREFIX_PATTERN, "[REDACTED]");

  for (const secret of extraSecrets) {
    const trimmed = secret?.trim();
    if (trimmed && trimmed.length >= 6) {
      result = result.split(trimmed).join("[REDACTED]");
    }
  }
  return result;
}
