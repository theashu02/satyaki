export function sanitizeProviderError(
  error: unknown,
  fallback = "Unknown error",
): string {
  const message =
    error instanceof Error && error.message.trim()
      ? error.message.trim()
      : fallback;
  return message
    .replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]")
    .replace(/(x-api-key\s*[:=]\s*)[^\s,;]+/gi, "$1[redacted]")
    .replace(/([?&](?:api_key|key|token)=)[^&\s]+/gi, "$1[redacted]")
    .replace(/(?:sk|cfut)_[a-zA-Z0-9_-]{6,}/g, "[redacted]")
    .replace(/sk-[a-zA-Z0-9_-]{6,}/g, "[redacted]");
}
