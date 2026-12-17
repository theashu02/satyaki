export function compactGitHubToolOutput(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => compactGitHubToolOutput(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (
      key.endsWith("_url") &&
      key !== "html_url" &&
      key !== "profile_url" &&
      typeof val === "string" &&
      (val.includes("{") || val.startsWith("https://api.github.com/"))
    ) {
      continue;
    }
    out[key] = compactGitHubToolOutput(val, depth + 1);
  }
  return out;
}
