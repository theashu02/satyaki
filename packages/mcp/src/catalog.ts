import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type {
  McpConnectorCatalogItem,
  McpConnectorPresetOption,
  McpProviderId,
} from "@satyaki/types";

export const MCP_CONNECTOR_CATALOG: readonly McpConnectorCatalogItem[] = [
  {
    providerId: "database",
    name: "Database",
    description:
      "Connect MongoDB, PostgreSQL, or SQL databases via official stdio MCP servers.",
    category: "data",
    defaultTransport: "stdio",
    supportedAuthModes: ["stdio"],
    docsUrl: "https://github.com/mongodb-js/mongodb-mcp-server",
    presets: [
      {
        id: "mongodb-official",
        label: "MongoDB (Official MCP)",
        description:
          "Official mongodb-mcp-server over stdio in read-only mode by default.",
        transport: "stdio",
        authMode: "stdio",
        command: "npx",
        args: ["-y", "mongodb-mcp-server@latest", "--readOnly"],
        envKeys: [
          {
            key: "MDB_MCP_CONNECTION_STRING",
            label: "MongoDB Connection String",
            placeholder: "mongodb+srv://user:password@cluster.mongodb.net/db",
            required: true,
            secret: true,
          },
        ],
      },
      {
        id: "postgres-mcp",
        label: "PostgreSQL (MCP Server)",
        description:
          "Inspect PostgreSQL schemas and execute read-only SQL queries via MCP.",
        transport: "stdio",
        authMode: "stdio",
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-postgres", "${DATABASE_URI}"],
        envKeys: [
          {
            key: "DATABASE_URI",
            label: "PostgreSQL Connection URI",
            placeholder: "postgresql://user:password@localhost:5432/dbname",
            required: true,
            secret: true,
          },
        ],
      },
    ],
  },
  {
    providerId: "notion",
    name: "Notion",
    description:
      "Search pages, read databases, and create Notion docs via Official Notion MCP.",
    category: "productivity",
    defaultTransport: "http",
    defaultUrl: "https://mcp.notion.com/mcp",
    supportedAuthModes: ["oauth", "stdio", "token"],
    docsUrl: "https://developers.notion.com/docs/mcp",
    presets: [
      {
        id: "notion-oauth",
        label: "Notion Cloud MCP (OAuth)",
        description: "Official hosted Notion MCP server with OAuth 2.1.",
        transport: "http",
        authMode: "oauth",
        url: "https://mcp.notion.com/mcp",
      },
      {
        id: "notion-token-stdio",
        label: "Notion Integration Token (Stdio)",
        description:
          "Official @notionhq/notion-mcp-server using your Notion internal integration token.",
        transport: "stdio",
        authMode: "stdio",
        command: "npx",
        args: ["-y", "@notionhq/notion-mcp-server"],
        envKeys: [
          {
            key: "NOTION_TOKEN",
            label: "Notion Integration Token",
            placeholder: "ntn_...",
            required: true,
            secret: true,
          },
        ],
      },
    ],
  },
  {
    providerId: "linear",
    name: "Linear",
    description:
      "Query issues, cycles, projects, and comments through Official Linear MCP.",
    category: "engineering",
    defaultTransport: "http",
    defaultUrl: "https://mcp.linear.app/mcp",
    supportedAuthModes: ["oauth", "token"],
    docsUrl: "https://linear.app/docs/mcp",
    presets: [
      {
        id: "linear-oauth",
        label: "Linear Cloud MCP (OAuth)",
        description: "Official Linear Streamable HTTP MCP with OAuth 2.1.",
        transport: "http",
        authMode: "oauth",
        url: "https://mcp.linear.app/mcp",
      },
      {
        id: "linear-token",
        label: "Linear API Key (Bearer)",
        description: "Connect directly to Linear MCP using a personal API key.",
        transport: "http",
        authMode: "token",
        url: "https://mcp.linear.app/mcp",
        tokenPlaceholder: "lin_api_...",
        tokenHelp: "Created in Linear Settings -> Security & access -> Personal API keys.",
      },
    ],
  },
  {
    providerId: "slack",
    name: "Slack (Official)",
    description:
      "Search messages, channels, threads, and canvases via Official Slack MCP.",
    category: "communication",
    defaultTransport: "http",
    defaultUrl: "https://mcp.slack.com/mcp",
    supportedAuthModes: ["oauth", "token"],
    docsUrl: "https://docs.slack.dev/ai/mcp-server",
    presets: [
      {
        id: "slack-oauth",
        label: "Slack Official MCP (OAuth)",
        description:
          "Official Slack Streamable HTTP MCP endpoint with OAuth 2.1 (requires a Slack App Client ID & Secret).",
        transport: "http",
        authMode: "oauth",
        url: "https://mcp.slack.com/mcp",
        requiresOAuthClientCredentials: true,
        defaultOAuthScopes: [
          "channels:read",
          "channels:history",
          "groups:read",
          "groups:history",
          "im:read",
          "im:history",
          "mpim:read",
          "mpim:history",
          "users:read",
          "search:read.public",
          "search:read.private",
          "search:read.files",
          "chat:write",
          "reactions:read",
          "reactions:write",
          "files:read",
          "canvases:read",
        ],
        oauthSetupHelp:
          "Enable MCP server access on your Slack App (api.slack.com/apps), add matching User Token Scopes, and register the Redirect URL below under OAuth & Permissions.",
      },
      {
        id: "slack-token",
        label: "Slack OAuth User/Bot Token",
        description: "Connect to Official Slack MCP with an existing xoxp- or xoxb- token.",
        transport: "http",
        authMode: "token",
        url: "https://mcp.slack.com/mcp",
        tokenPlaceholder: "xoxp-... or xoxb-...",
        tokenHelp: "Requires Slack MCP-enabled app user or bot OAuth token.",
      },
    ],
  },
  {
    providerId: "figma",
    name: "Figma (Official)",
    description:
      "Inspect frames, design tokens, Dev Mode context, and Code Connect via Official Figma MCP.",
    category: "design",
    defaultTransport: "http",
    defaultUrl: "https://mcp.figma.com/mcp",
    supportedAuthModes: ["oauth", "headers", "token"],
    docsUrl: "https://help.figma.com/hc/en-us/articles/32132100833559",
    presets: [
      {
        id: "figma-oauth",
        label: "Figma Remote MCP (OAuth)",
        description: "Official hosted Figma MCP server with OAuth 2.1.",
        transport: "http",
        authMode: "oauth",
        url: "https://mcp.figma.com/mcp",
      },
      {
        id: "figma-desktop",
        label: "Figma Desktop Local MCP",
        description: "Connect to the local Figma Desktop Dev Mode server (127.0.0.1:3845).",
        transport: "http",
        authMode: "headers",
        url: "http://127.0.0.1:3845/mcp",
      },
      {
        id: "figma-token",
        label: "Figma Remote MCP (Bearer Token)",
        description: "Connect to Figma Remote MCP with a Bearer token or X-Figma-Token.",
        transport: "http",
        authMode: "token",
        url: "https://mcp.figma.com/mcp",
        tokenPlaceholder: "figd_...",
      },
    ],
  },
  {
    providerId: "github",
    name: "GitHub (Official)",
    description:
      "Search repositories, pull requests, issues, and code via Official GitHub MCP.",
    category: "engineering",
    defaultTransport: "http",
    defaultUrl: "https://api.githubcopilot.com/mcp/",
    supportedAuthModes: ["token", "oauth"],
    docsUrl: "https://github.com/github/github-mcp-server",
    presets: [
      {
        id: "github-pat",
        label: "GitHub Remote MCP (Personal Access Token)",
        description:
          "Official GitHub remote MCP endpoint authenticated with a GitHub PAT.",
        transport: "http",
        authMode: "token",
        url: "https://api.githubcopilot.com/mcp/",
        tokenPlaceholder: "github_pat_... or ghp_...",
        tokenHelp: "Create a fine-grained PAT in GitHub Settings -> Developer settings.",
      },
      {
        id: "github-oauth",
        label: "GitHub Remote MCP (OAuth)",
        description: "Official GitHub remote MCP endpoint with OAuth 2.1.",
        transport: "http",
        authMode: "oauth",
        url: "https://api.githubcopilot.com/mcp/",
      },
    ],
  },
  {
    providerId: "firecrawl",
    name: "Firecrawl",
    description:
      "Search the web and scrape, map, crawl, or extract structured data from any website via Firecrawl MCP.",
    category: "data",
    defaultTransport: "http",
    defaultUrl: "https://mcp.firecrawl.dev/v2/mcp",
    supportedAuthModes: ["headers", "oauth", "token", "stdio"],
    docsUrl: "https://docs.firecrawl.dev/mcp-server",
    presets: [
      {
        id: "firecrawl-keyless",
        label: "Hosted Keyless (No API key)",
        description:
          "Official keyless Streamable HTTP server for firecrawl_search, firecrawl_scrape, and firecrawl_parse (IP rate-limited).",
        transport: "http",
        authMode: "headers",
        url: "https://mcp.firecrawl.dev/v2/mcp",
      },
      {
        id: "firecrawl-oauth",
        label: "Hosted OAuth (Sign in)",
        description:
          "Official Firecrawl hosted MCP endpoint with OAuth 2.1 browser sign-in for full tools and account quotas.",
        transport: "http",
        authMode: "oauth",
        url: "https://mcp.firecrawl.dev/v2/mcp-oauth",
      },
      {
        id: "firecrawl-token",
        label: "Hosted Bearer API Key",
        description:
          "Connect to https://mcp.firecrawl.dev/v2/mcp with your Firecrawl API key (Authorization: Bearer fc-...).",
        transport: "http",
        authMode: "token",
        url: "https://mcp.firecrawl.dev/v2/mcp",
        tokenPlaceholder: "fc-...",
        tokenHelp:
          "Full Firecrawl MCP toolset (scrape, search, map, crawl, extract) authenticated with a Bearer key.",
      },
      {
        id: "firecrawl-stdio",
        label: "Local npx server (stdio)",
        description:
          "Run firecrawl-mcp locally via npx with FIRECRAWL_API_KEY in the process environment.",
        transport: "stdio",
        authMode: "stdio",
        command: "npx",
        args: ["-y", "firecrawl-mcp"],
        envKeys: [
          {
            key: "FIRECRAWL_API_KEY",
            label: "Firecrawl API Key",
            placeholder: "fc-...",
            required: true,
            secret: true,
          },
        ],
      },
    ],
  },
  {
    providerId: "custom",
    name: "Custom MCP",
    description:
      "Connect any Streamable HTTP / SSE MCP server or allowlisted local stdio server.",
    category: "custom",
    defaultTransport: "http",
    supportedAuthModes: ["oauth", "token", "headers", "stdio"],
    presets: [
      {
        id: "custom-http",
        label: "Custom Streamable HTTP MCP",
        description: "Remote or local HTTP/HTTPS MCP server URL.",
        transport: "http",
        authMode: "headers",
        url: "https://example.com/mcp",
      },
      {
        id: "custom-stdio",
        label: "Custom Stdio MCP",
        description: "Local MCP package launched via an allowlisted runtime (npx, uvx, node, bun).",
        transport: "stdio",
        authMode: "stdio",
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-everything"],
      },
    ],
  },
];

export function getCatalogItem(
  providerId: McpProviderId,
): McpConnectorCatalogItem {
  const item = MCP_CONNECTOR_CATALOG.find(
    (entry) => entry.providerId === providerId,
  );
  if (!item) {
    throw new Error(`Unknown MCP provider: ${providerId}`);
  }
  return item;
}

export function findPresetOption(
  providerId: McpProviderId,
  presetId?: string,
): McpConnectorPresetOption | undefined {
  const item = getCatalogItem(providerId);
  if (!presetId) {
    return item.presets[0];
  }
  return item.presets.find((preset) => preset.id === presetId);
}

function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.replace(/^\[|\]$/g, "").toLowerCase();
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

  if (a === 169 && b === 254) {
    return "metadata";
  }
  if (a === 0 || a === 10 || a >= 224) {
    return "private";
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return "private";
  }
  if (a === 192 && b === 168) {
    return "private";
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return "private";
  }
  return null;
}

function isBlockedIpv6(ip: string): "metadata" | "private" | null {
  const normalized = ip.replace(/^\[|\]$/g, "").toLowerCase();
  if (normalized === "::") {
    return "private";
  }
  if (normalized.startsWith("::ffff:")) {
    return isBlockedIpv4(normalized.slice("::ffff:".length));
  }
  if (/^fe[89ab]/.test(normalized)) {
    return "metadata";
  }
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) {
    return "private";
  }
  return null;
}

export function checkIpSafety(
  ipOrHost: string,
  options?: { allowLoopback?: boolean; allowPrivateNetwork?: boolean },
): void {
  const allowLoopback = options?.allowLoopback ?? true;
  const allowPrivate =
    options?.allowPrivateNetwork ??
    process.env.MCP_ALLOW_PRIVATE_NETWORK === "true";

  const bare = ipOrHost.replace(/^\[|\]$/g, "");
  const ipVersion = isIP(bare);
  if (ipVersion === 0) {
    return;
  }

  if (bare === "127.0.0.1" || bare === "::1") {
    if (!allowLoopback && !allowPrivate) {
      throw new Error(`Loopback MCP URL host '${bare}' is not permitted.`);
    }
    return;
  }

  const blockReason =
    ipVersion === 4 ? isBlockedIpv4(bare) : isBlockedIpv6(bare);
  if (blockReason === "metadata") {
    throw new Error(`Cloud metadata / link-local IP '${bare}' is blocked.`);
  }
  if (blockReason === "private" && !allowPrivate) {
    throw new Error(`Private network IP '${bare}' is not permitted.`);
  }
}

/**
 * Validates HTTP(S) MCP server URLs against scheme, credential-in-URL, metadata IP,
 * and private CIDR SSRF vectors.
 */
export function assertSafeMcpUrl(
  rawUrl: string,
  options?: { allowLoopback?: boolean; allowPrivateNetwork?: boolean },
): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid MCP URL: '${rawUrl}'`);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(
      `Unsupported MCP URL scheme '${parsed.protocol}'; expected https:// or http://.`,
    );
  }

  if (parsed.username || parsed.password) {
    throw new Error(
      "MCP URLs must not embed username/password credentials; configure headers or tokens instead.",
    );
  }

  const allowLoopback = options?.allowLoopback ?? true;
  const hostname = parsed.hostname.toLowerCase();

  if (parsed.protocol === "http:" && !isLoopbackHost(hostname)) {
    if (process.env.MCP_ALLOW_INSECURE_HTTP !== "true") {
      throw new Error(
        "Plain HTTP MCP URLs are only permitted for loopback hosts (localhost / 127.0.0.1).",
      );
    }
  }

  if (hostname === "metadata.google.internal" || hostname.endsWith(".internal")) {
    if (process.env.MCP_ALLOW_PRIVATE_NETWORK !== "true") {
      throw new Error(`Host '${hostname}' is blocked for SSRF protection.`);
    }
  }

  checkIpSafety(hostname, { allowLoopback, ...options });
  return parsed;
}

/**
 * Performs URL validation plus asynchronous DNS resolution check to mitigate DNS rebinding SSRF.
 */
export async function assertSafeMcpHttpTarget(
  rawUrl: string,
  options?: { allowLoopback?: boolean; allowPrivateNetwork?: boolean },
): Promise<URL> {
  const parsed = assertSafeMcpUrl(rawUrl, options);
  const bareHost = parsed.hostname.replace(/^\[|\]$/g, "");
  if (isIP(bareHost) !== 0 || isLoopbackHost(bareHost)) {
    return parsed;
  }

  try {
    const records = await lookup(bareHost, { all: true });
    for (const rec of records) {
      checkIpSafety(rec.address, options);
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("blocked") ||
        error.message.includes("not permitted"))
    ) {
      throw error;
    }
    // Let actual fetch report transient DNS lookup errors cleanly
  }

  return parsed;
}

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

/**
 * Validates stdio executable names and argument arrays without spawning a shell.
 */
export function assertSafeStdioSpec(
  command: string,
  args: readonly string[] = [],
): { command: string; args: string[] } {
  const trimmedCommand = command.trim();
  if (!trimmedCommand || UNSAFE_ARG_PATTERN.test(trimmedCommand)) {
    throw new Error("Invalid stdio command.");
  }

  if (/[\\/]/.test(trimmedCommand) || trimmedCommand.includes(" ")) {
    if (process.env.MCP_ALLOW_UNSAFE_STDIO !== "true") {
      throw new Error(
        "Custom stdio paths/shell commands are disabled; specify an allowlisted executable name (npx, uvx, node, bun, python, python3).",
      );
    }
  } else if (
    !DEFAULT_ALLOWED_STDIO_COMMANDS.has(trimmedCommand.toLowerCase()) &&
    process.env.MCP_ALLOW_UNSAFE_STDIO !== "true"
  ) {
    throw new Error(
      `Stdio command '${trimmedCommand}' is not in the default allowlist (npx, uvx, node, bun, python, python3).`,
    );
  }

  const sanitizedArgs = args.map((arg) => {
    if (UNSAFE_ARG_PATTERN.test(arg)) {
      throw new Error("Stdio argument contains invalid control characters.");
    }
    return arg;
  });

  return { command: trimmedCommand, args: sanitizedArgs };
}
