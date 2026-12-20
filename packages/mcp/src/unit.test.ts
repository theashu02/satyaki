import { describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertSafeMcpUrl,
  assertSafeStdioSpec,
  decryptJson,
  encryptJson,
  FileMcpConnectionStore,
  MemoryMcpConnectionStore,
  McpConnectorManager,
  buildAiSdkMcpTools,
  findMatchingMcpToolName,
  MCP_CONNECTOR_CATALOG,
  OAuthPendingStateRegistry,
  publicMcpToolName,
  resolveAiSdkToolName,
  resolveMongoSrvConnectionString,
  scrubMcpSecret,
  stripSecretsForPublic,
  writeSecretsToRecord,
  type McpConnectionRecord,
} from "./index.js";

describe("@satyaki/mcp naming & catalog", () => {
  it("exposes database, notion, linear, slack, figma, github, firecrawl, himalayas, and custom connectors", () => {
    const ids = MCP_CONNECTOR_CATALOG.map((item) => item.providerId);
    expect(ids).toEqual([
      "database",
      "notion",
      "linear",
      "slack",
      "figma",
      "github",
      "firecrawl",
      "himalayas",
      "custom",
    ]);

    const db = MCP_CONNECTOR_CATALOG.find((item) => item.providerId === "database");
    expect(db?.presets.some((p) => p.id === "mongodb-official")).toBe(true);
    expect(db?.presets.some((p) => p.id === "postgres-mcp")).toBe(true);

    const firecrawl = MCP_CONNECTOR_CATALOG.find((item) => item.providerId === "firecrawl");
    expect(firecrawl?.presets.map((p) => p.id)).toEqual([
      "firecrawl-keyless",
      "firecrawl-oauth",
      "firecrawl-token",
      "firecrawl-stdio",
    ]);
    expect(firecrawl?.presets.find((p) => p.id === "firecrawl-keyless")?.url).toBe(
      "https://mcp.firecrawl.dev/v2/mcp",
    );
    expect(firecrawl?.presets.find((p) => p.id === "firecrawl-oauth")?.url).toBe(
      "https://mcp.firecrawl.dev/v2/mcp-oauth",
    );

    const himalayas = MCP_CONNECTOR_CATALOG.find((item) => item.providerId === "himalayas");
    expect(himalayas?.presets.map((p) => p.id)).toEqual([
      "himalayas-public",
      "himalayas-oauth",
    ]);
    expect(himalayas?.presets.find((p) => p.id === "himalayas-public")?.url).toBe(
      "https://mcp.himalayas.app/mcp",
    );
    expect(himalayas?.presets.find((p) => p.id === "himalayas-oauth")?.url).toBe(
      "https://mcp.himalayas.app/mcp",
    );
  });

  it("generates bounded collision-safe tool names under 64 chars", () => {
    const used = new Set<string>();
    const longName = "very_long_database_aggregation_pipeline_query_execution_tool_name";
    const first = publicMcpToolName("mongodb-prod", longName, used);
    const second = publicMcpToolName("mongodb-prod", longName, used);
    const third = publicMcpToolName("mongodb-prod", "find_docs", used);

    expect(first.length).toBeLessThanOrEqual(64);
    expect(second.length).toBeLessThanOrEqual(64);
    expect(first).not.toBe(second);
    expect(third).toBe("mcp__mongodb-prod__find_docs");
    expect(first).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  });

  it("uses clean unprefixed tool names when unique, disambiguates collisions, and repairs stripped prefixes", () => {
    const used = new Set<string>();
    const unique = resolveAiSdkToolName({
      rawToolName: "get_me",
      providerId: "github",
      connectorSlug: "github-remote-1234",
      isRawNameColliding: false,
      usedNames: used,
    });
    expect(unique).toBe("get_me");

    const collidingGithub = resolveAiSdkToolName({
      rawToolName: "search",
      providerId: "github",
      connectorSlug: "github-remote-1234",
      isRawNameColliding: true,
      usedNames: used,
    });
    const collidingNotion = resolveAiSdkToolName({
      rawToolName: "search",
      providerId: "notion",
      connectorSlug: "notion-cloud-5678",
      isRawNameColliding: true,
      usedNames: used,
    });
    expect(collidingGithub).toBe("github__search");
    expect(collidingNotion).toBe("notion__search");

    // Prefix repair resolves unambiguous match and returns null on ambiguous match
    expect(
      findMatchingMcpToolName("get_me", ["github__get_me", "github__search"]),
    ).toBe("github__get_me");
    expect(
      findMatchingMcpToolName("mcp__github__get_me", ["get_me", "list_commits"]),
    ).toBe("get_me");
    expect(
      findMatchingMcpToolName("search", ["github__search", "notion__search"]),
    ).toBeNull();
  });

  it("blocks SSRF metadata IPs, private CIDRs, and insecure non-loopback HTTP URLs", () => {
    expect(() => assertSafeMcpUrl("https://mcp.notion.com/mcp")).not.toThrow();
    expect(() => assertSafeMcpUrl("https://mcp.firecrawl.dev/v2/mcp")).not.toThrow();
    expect(() => assertSafeMcpUrl("https://mcp.himalayas.app/mcp")).not.toThrow();
    expect(() => assertSafeMcpUrl("http://127.0.0.1:3845/mcp")).not.toThrow();
    expect(() => assertSafeMcpUrl("http://remote-mcp.example.com/mcp")).toThrow();
    expect(() => assertSafeMcpUrl("https://169.254.169.254/latest/meta-data")).toThrow();
    expect(() => assertSafeMcpUrl("https://[fe90::1]/mcp")).toThrow();
    expect(() => assertSafeMcpUrl("https://10.0.0.12/mcp")).toThrow();
    expect(() => assertSafeMcpUrl("https://192.168.1.10/mcp")).toThrow();
    expect(() => assertSafeMcpUrl("file:///etc/passwd")).toThrow();
    expect(() => assertSafeMcpUrl("https://user:pass@mcp.linear.app/mcp")).toThrow();
  });

  it("validates stdio commands against allowlist and rejects injection characters", () => {
    expect(assertSafeStdioSpec("npx", ["-y", "@mongodb-js/mongodb-mcp-server"])).toEqual({
      command: "npx",
      args: ["-y", "@mongodb-js/mongodb-mcp-server"],
    });
    expect(() => assertSafeStdioSpec("bash", ["-c", "whoami"])).toThrow();
    expect(() => assertSafeStdioSpec("npx", ["ok\nrm -rf /"])).toThrow();
  });

  it("expands mongodb+srv URIs into standard seedlist URIs preserving credentials, db path, TXT defaults, and query overrides", async () => {
    const expanded = await resolveMongoSrvConnectionString(
      "mongodb+srv://alice:secret@cluster0.example.mongodb.net/mydb?retryWrites=true&authSource=custom",
      {
        resolveSrvFn: async (target) => {
          expect(target).toBe("_mongodb._tcp.cluster0.example.mongodb.net");
          return [
            { name: "shard-00-00.example.mongodb.net.", port: 27017 },
            { name: "shard-00-01.example.mongodb.net", port: 27017 },
          ];
        },
        resolveTxtFn: async () => [
          ["authSource=admin&replicaSet=atlas-rs-0"],
        ],
      },
    );

    expect(expanded).toStartWith(
      "mongodb://alice:secret@shard-00-00.example.mongodb.net:27017,shard-00-01.example.mongodb.net:27017/mydb?",
    );
    const params = new URLSearchParams(expanded.split("?")[1] ?? "");
    expect(params.get("tls")).toBe("true");
    expect(params.get("replicaSet")).toBe("atlas-rs-0");
    // Explicit URI authSource overrides TXT default
    expect(params.get("authSource")).toBe("custom");
    expect(params.get("retryWrites")).toBe("true");

    // Non-SRV URIs pass through unchanged
    expect(
      await resolveMongoSrvConnectionString("mongodb://127.0.0.1:27017/local"),
    ).toBe("mongodb://127.0.0.1:27017/local");
  });
});

describe("@satyaki/mcp crypto & secret scrubbing", () => {
  it("encrypts and decrypts payloads with AES-256-GCM and rejects tampering", () => {
    const key = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const encrypted = encryptJson({ bearerToken: "lin_api_secret_123" }, key);
    expect(JSON.stringify(encrypted)).not.toContain("lin_api_secret_123");

    const decrypted = decryptJson<{ bearerToken: string }>(encrypted, key);
    expect(decrypted.bearerToken).toBe("lin_api_secret_123");

    const tampered = { ...encrypted, ciphertext: "AAAA" + encrypted.ciphertext.slice(4) };
    expect(() => decryptJson(tampered, key)).toThrow(
      "Unable to decrypt stored MCP credentials",
    );

    // Local dev fallback migration: payload encrypted before MCP_ENCRYPTION_KEY was configured
    const prevEnvKey = process.env.MCP_ENCRYPTION_KEY;
    delete process.env.MCP_ENCRYPTION_KEY;
    try {
      const legacyEncrypted = encryptJson({ bearerToken: "ghp_legacy_dev_123" });
      const migrated = decryptJson<{ bearerToken: string }>(legacyEncrypted, key);
      expect(migrated.bearerToken).toBe("ghp_legacy_dev_123");
    } finally {
      if (prevEnvKey !== undefined) {
        process.env.MCP_ENCRYPTION_KEY = prevEnvKey;
      }
    }
  });

  it("scrubs database URIs, Bearer tokens, headers, and vendor API keys", () => {
    const raw =
      "Error connecting to mongodb+srv://alice:SuperSecret99@cluster0.mongodb.net/app with Authorization: Bearer top_secret_jwt_value, ghp_1234567890abcdef, and fc-firecrawlsecret123";
    const cleaned = scrubMcpSecret(raw, ["top_secret_jwt_value"]);
    expect(cleaned).not.toContain("SuperSecret99");
    expect(cleaned).not.toContain("top_secret_jwt_value");
    expect(cleaned).not.toContain("ghp_1234567890abcdef");
    expect(cleaned).not.toContain("fc-firecrawlsecret123");
    expect(cleaned).toContain("[REDACTED]");
  });
});

describe("@satyaki/mcp store & OAuth state registry", () => {
  it("persists encrypted records atomically under concurrent writes without exposing secrets", async () => {
    const dir = await mkdtemp(join(tmpdir(), "satyaki-mcp-store-"));
    try {
      const filePath = join(dir, "connectors.json");
      const store = new FileMcpConnectionStore(filePath);
      const base: McpConnectionRecord = {
        id: "mcp_1",
        providerId: "database",
        name: "Prod Mongo",
        slug: "database-prod-mongo",
        transport: "stdio",
        authMode: "stdio",
        command: "npx",
        args: ["-y", "@mongodb-js/mongodb-mcp-server"],
        hasCredentials: false,
        enabled: true,
        status: "disconnected",
        tools: [],
        toolCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await Promise.all([
        store.upsert(
          writeSecretsToRecord(
            base,
            { env: { MDB_MCP_CONNECTION_STRING: "mongodb+srv://u:p@host/db" } },
            "test-secret-key",
          ),
        ),
        store.upsert({ ...base, id: "mcp_2", name: "Slack Official" }),
      ]);

      const reloaded = new FileMcpConnectionStore(filePath);
      const list = await reloaded.list();
      expect(list.length).toBe(2);

      const dbRec = await reloaded.get("mcp_1");
      expect(dbRec).not.toBeNull();
      expect(dbRec!.hasCredentials).toBe(true);
      const pub = stripSecretsForPublic(dbRec!);
      expect("encryptedSecrets" in pub).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("bounds pending OAuth state entries and expires stale ones cleanly", () => {
    const registry = new OAuthPendingStateRegistry({ ttlMs: 1000, maxEntries: 2 });
    const s1 = registry.create("c1", "http://localhost/cb");
    const s2 = registry.create("c2", "http://localhost/cb");
    const s3 = registry.create("c3", "http://localhost/cb");

    expect(registry.size).toBe(2);
    expect(registry.consume(s1.state)).toBeNull();
    expect(registry.consume(s2.state)?.connectorId).toBe("c2");
    expect(registry.consume(s2.state)).toBeNull(); // single-use

    registry.sweepExpired(s3.createdAt + 2000);
    expect(registry.size).toBe(0);
    registry.dispose();
  });
});

it("loads only requested connector IDs once when preparing model tools", async () => {
  const lookedUp: string[] = [];
  class LookupStore extends MemoryMcpConnectionStore {
    override async get(id: string) {
      lookedUp.push(id);
      return super.get(id);
    }
    override async list(): Promise<McpConnectionRecord[]> {
      throw new Error("Unexpected full-store scan");
    }
  }
  const manager = new McpConnectorManager({ store: new LookupStore() });
  try {
    const connector = await manager.createConnector({
      providerId: "custom", url: "https://example.com/mcp", enabled: false,
    });
    const toolkit = await buildAiSdkMcpTools({
      manager, connectorIds: [connector.id, "missing", " " + connector.id + " "],
    });
    expect(lookedUp).toEqual([connector.id, "missing"]);
    expect(toolkit.connectors).toEqual([]);
    expect(toolkit.connectionErrors).toEqual([]);
  } finally {
    await manager.disposeAll();
  }
});

it("recovers after a failed file-store commit without publishing the rejected change", async () => {
  const dir = await mkdtemp(join(tmpdir(), "mcp-rollback-"));
  const file = join(dir, "connectors.json");
  const store = new FileMcpConnectionStore(file);
  const manager = new McpConnectorManager({ store });
  try {
    const input = { providerId: "custom", url: "https://example.com/mcp" } as const;
    await store.list();
    await mkdir(file);
    await expect(manager.createConnector(input)).rejects.toThrow();
    await rm(file, { recursive: true });
    expect(await store.list()).toEqual([]);
    const saved = await manager.createConnector(input);
    await store.flush();
    expect((await store.get(saved.id))?.id).toBe(saved.id);
  } finally {
    await manager.disposeAll();
    await rm(dir, { recursive: true, force: true });
  }
});

it("keeps keyless Himalayas connector connected when an auth-gated tool fails with Authentication required", async () => {
  const fakeClient = {
    listTools: async () => ({
      tools: [
        { name: "search_jobs", description: "Search public remote jobs" },
        { name: "get_my_profile", description: "Get authenticated profile" },
      ],
    }),
    callTool: async ({ name }: { name: string }) => {
      if (name === "get_my_profile") {
        throw new Error(
          'Streamable HTTP error: Error POSTing to endpoint: {"jsonrpc":"2.0","id":2,"error":{"code":-32001,"message":"Authentication required. Connect your Himalayas account to use this tool."}}',
        );
      }
      return { content: [{ type: "text", text: "Found 42 remote jobs" }] };
    },
  };
  const manager = new McpConnectorManager({
    store: new MemoryMcpConnectionStore(),
    openClient: async () => ({
      client: fakeClient as never,
      transport: {} as never,
      close: async () => {},
      getRecentStderr: () => "",
    }),
  });
  try {
    const connector = await manager.createConnector({
      providerId: "himalayas",
      presetId: "himalayas-public",
    });
    const synced = await manager.refreshConnector(connector.id);
    expect(synced.status).toBe("connected");
    expect(synced.toolCount).toBe(2);

    await expect(
      manager.callTool(connector.id, "get_my_profile", {}),
    ).rejects.toThrow("Authentication required");

    expect((await manager.getConnector(connector.id))?.status).toBe("connected");
    const pub = await manager.callTool(connector.id, "search_jobs", {});
    expect(pub.isError).toBe(false);
    expect(JSON.stringify(pub.content)).toContain("Found 42 remote jobs");
  } finally {
    await manager.disposeAll();
  }
});
