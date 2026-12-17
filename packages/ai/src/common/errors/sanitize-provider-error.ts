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
    .replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]")
    .replace(/(x-api-key\s*[:=]\s*)[^\s,;]+/gi, "$1[redacted]")
    .replace(/([?&](?:api_key|key|token)=)[^&\s]+/gi, "$1[redacted]")
    .replace(/(?:sk|cfut)_[a-zA-Z0-9_-]{6,}/g, "[redacted]")
    .replace(/(?:sk|fc)-[a-zA-Z0-9_-]{6,}/g, "[redacted]");

  const trimmedSecret = secret?.trim();
  if (trimmedSecret) {
    sanitized = sanitized.split(trimmedSecret).join("[redacted]");
  }
  return sanitized;
}
