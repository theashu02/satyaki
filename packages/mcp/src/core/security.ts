import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { getSecurityConfig } from "./config.js";
import { McpSecurityError } from "./errors.js";

export const DEFAULT_ALLOWED_STDIO_COMMANDS = new Set([
  "npx",
  "npx.cmd",
  "uvx",
  "node",
  "bun",
  "python",
  "python3",
]);

const UNSAFE_ARG_PATTERN = /[\0\r\n]/;

function stripIpv6Brackets(host: string): string {
  return host.replace(/^\[|\]$/g, "");
}

function isLoopbackHost(hostname: string): boolean {
  const normalized = stripIpv6Brackets(hostname).toLowerCase();
  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1"
  );
}

function isBlockedIpv4(ip: string): "metadata" | "private" | null {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) {
    return "private";
  }
  const a = parts[0]!;
  const b = parts[1]!;

  if (a === 169 && b === 254) return "metadata";
  if (a === 0 || a === 10 || a >= 224) return "private";
  if (a === 172 && b >= 16 && b <= 31) return "private";
  if (a === 192 && b === 168) return "private";
  if (a === 100 && b >= 64 && b <= 127) return "private";
  return null;
}

function isBlockedIpv6(ip: string): "metadata" | "private" | null {
  const normalized = stripIpv6Brackets(ip).toLowerCase();
  if (normalized === "::") return "private";
  if (normalized.startsWith("::ffff:")) {
    return isBlockedIpv4(normalized.slice("::ffff:".length));
  }
  if (/^fe[89ab]/.test(normalized)) return "metadata";
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return "private";
  return null;
}

export function checkIpSafety(
  ipOrHost: string,
  options?: { allowLoopback?: boolean; allowPrivateNetwork?: boolean },
): void {
  const allowLoopback = options?.allowLoopback ?? true;
  const allowPrivate =
    options?.allowPrivateNetwork ?? getSecurityConfig().allowPrivateNetwork;

  const bare = stripIpv6Brackets(ipOrHost);
  const ipVersion = isIP(bare);
  if (ipVersion === 0) return;

  if (bare === "127.0.0.1" || bare === "::1") {
    if (!allowLoopback && !allowPrivate) {
      throw new McpSecurityError(
        `Loopback MCP URL host '${bare}' is not permitted.`,
      );
    }
    return;
  }

  const blockReason =
    ipVersion === 4 ? isBlockedIpv4(bare) : isBlockedIpv6(bare);
  if (blockReason === "metadata") {
    throw new McpSecurityError(
      `Cloud metadata / link-local IP '${bare}' is blocked.`,
    );
  }
  if (blockReason === "private" && !allowPrivate) {
    throw new McpSecurityError(`Private network IP '${bare}' is not permitted.`);
  }
}

export function assertSafeMcpUrl(
  rawUrl: string,
  options?: { allowLoopback?: boolean; allowPrivateNetwork?: boolean },
): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new McpSecurityError(`Invalid MCP URL: '${rawUrl}'`);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new McpSecurityError(
      `Unsupported MCP URL scheme '${parsed.protocol}'; expected https:// or http://.`,
    );
  }

  if (parsed.username || parsed.password) {
    throw new McpSecurityError(
      "MCP URLs must not embed username/password credentials; configure headers or tokens instead.",
    );
  }

  const security = getSecurityConfig();
  const allowLoopback = options?.allowLoopback ?? true;
  const hostname = parsed.hostname.toLowerCase();

  if (parsed.protocol === "http:" && !isLoopbackHost(hostname)) {
    if (!security.allowInsecureHttp) {
      throw new McpSecurityError(
        "Plain HTTP MCP URLs are only permitted for loopback hosts (localhost / 127.0.0.1).",
      );
    }
  }

  if (hostname === "metadata.google.internal" || hostname.endsWith(".internal")) {
    if (!security.allowPrivateNetwork) {
      throw new McpSecurityError(
        `Host '${hostname}' is blocked for SSRF protection.`,
      );
    }
  }

  checkIpSafety(hostname, { allowLoopback, ...options });
  return parsed;
}

export async function assertSafeMcpHttpTarget(
  rawUrl: string,
  options?: { allowLoopback?: boolean; allowPrivateNetwork?: boolean },
): Promise<URL> {
  const parsed = assertSafeMcpUrl(rawUrl, options);
  const bareHost = stripIpv6Brackets(parsed.hostname);
  if (isIP(bareHost) !== 0 || isLoopbackHost(bareHost)) {
    return parsed;
  }

  try {
    const records = await lookup(bareHost, { all: true });
    for (const rec of records) {
      checkIpSafety(rec.address, options);
    }
  } catch (error) {
    if (error instanceof McpSecurityError) {
      throw error;
    }
    // Let actual fetch report transient DNS lookup errors cleanly
  }

  return parsed;
}

export function assertSafeStdioSpec(
  command: string,
  args: readonly string[] = [],
): { command: string; args: string[] } {
  const trimmedCommand = command.trim();
  if (!trimmedCommand || UNSAFE_ARG_PATTERN.test(trimmedCommand)) {
    throw new McpSecurityError("Invalid stdio command.");
  }

  const { allowUnsafeStdio } = getSecurityConfig();
  if (/[\\/]/.test(trimmedCommand) || trimmedCommand.includes(" ")) {
    if (!allowUnsafeStdio) {
      throw new McpSecurityError(
        "Custom stdio paths/shell commands are disabled; specify an allowlisted executable name (npx, uvx, node, bun, python, python3).",
      );
    }
  } else if (
    !DEFAULT_ALLOWED_STDIO_COMMANDS.has(trimmedCommand.toLowerCase()) &&
    !allowUnsafeStdio
  ) {
    throw new McpSecurityError(
      `Stdio command '${trimmedCommand}' is not in the default allowlist (npx, uvx, node, bun, python, python3).`,
    );
  }

  const sanitizedArgs = args.map((arg) => {
    if (UNSAFE_ARG_PATTERN.test(arg)) {
      throw new McpSecurityError(
        "Stdio argument contains invalid control characters.",
      );
    }
    return arg;
  });

  return { command: trimmedCommand, args: sanitizedArgs };
}
