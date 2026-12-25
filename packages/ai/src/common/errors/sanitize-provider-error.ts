const BEARER_RE = /Bearer\s+[^\s]+/gi;
const API_KEY_HEADER_RE = /(x-api-key\s*[:=]\s*)[^\s,;]+/gi;
const QUERY_SECRET_RE = /([?&](?:api_key|key|token)=)[^&\s]+/gi;
const UNDERSCORE_SECRET_RE = /(?:sk|cfut)_[a-zA-Z0-9_-]{6,}/g;
const DASH_SECRET_RE = /(?:sk|fc)-[a-zA-Z0-9_-]{6,}/g;

export function sanitizeProviderError(
  error: unknown,
  fallback = "Unknown error",
  secret?: string,
): string {
  const message =
    error instanceof Error && error.message.trim()
      ? error.message.trim()
      : fallback;
  let sanitized = message
    .replace(BEARER_RE, "Bearer [redacted]")
    .replace(API_KEY_HEADER_RE, "$1[redacted]")
    .replace(QUERY_SECRET_RE, "$1[redacted]")
    .replace(UNDERSCORE_SECRET_RE, "[redacted]")
    .replace(DASH_SECRET_RE, "[redacted]");

  const trimmedSecret = secret?.trim();
  if (trimmedSecret) {
    sanitized = sanitized.replaceAll(trimmedSecret, "[redacted]");
  }
  return sanitized;
}
