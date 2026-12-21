import { describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertSafeMcpUrl,
  assertSafeStdioSpec,
  beginOAuthAuthorization,
  decryptJson,
  encryptJson,
  FileMcpConnectionStore,
  finishOAuthAuthorization,
  getOAuthClientMetadataUrl,
  MemoryMcpConnectionStore,
  McpConnectorManager,
  buildAiSdkMcpTools,
  findMatchingMcpToolName,
  MCP_CONNECTOR_CATALOG,
  OAuthPendingStateRegistry,
  publicMcpToolName,
  readSecretsFromRecord,
  resolveAiSdkToolName,
  resolveMongoSrvConnectionString,
  scrubMcpSecret,
  selectRelevantMcpTools,
  stripSecretsForPublic,
  writeSecretsToRecord,
  type McpConnectionRecord,
} from "./index.js";

describe("@satyaki/mcp naming & catalog", () => {
  it("exposes database, notion, linear, slack, figma, github, firecrawl, himalayas, ashby, vercel, and custom connectors", () => {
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
      "ashby",
      "vercel",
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

    const ashby = MCP_CONNECTOR_CATALOG.find((item) => item.providerId === "ashby");
    expect(ashby?.presets.map((p) => p.id)).toEqual(["ashby-oauth"]);
    expect(ashby?.presets[0]?.url).toBe("https://mcp.ashbyhq.com/mcp/v1");
    expect(ashby?.presets[0]?.authMode).toBe("oauth");
    expect(ashby?.presets[0]?.defaultOAuthScopes).toEqual([
      "openid",
      "mcp",
      "offline_access",
    ]);

    const vercel = MCP_CONNECTOR_CATALOG.find((item) => item.providerId === "vercel");
    expect(vercel?.presets.map((p) => p.id)).toEqual(["vercel-oauth"]);
    expect(vercel?.presets[0]?.url).toBe("https://mcp.vercel.com");
    expect(vercel?.presets[0]?.authMode).toBe("oauth");
    expect(vercel?.presets[0]?.defaultOAuthScopes).toEqual([
      "openid",
      "offline_access",
    ]);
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
    expect(() => assertSafeMcpUrl("https://mcp.ashbyhq.com/mcp/v1")).not.toThrow();
    expect(() => assertSafeMcpUrl("https://mcp.vercel.com")).not.toThrow();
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

it("discovers Ashby OAuth metadata, registers a public PKCE client via DCR, and requests documented scopes", async () => {
  const store = new MemoryMcpConnectionStore();
  const stateRegistry = new OAuthPendingStateRegistry({ ttlMs: 60_000, maxEntries: 8 });
  const manager = new McpConnectorManager({ store });
  let capturedDcrBody: Record<string, unknown> | null = null;
  const redirectUri = "http://localhost:4000/api/connectors/oauth/callback";

  const mockFetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (url === "https://mcp.ashbyhq.com/mcp/v1") {
      return new Response("", {
        status: 401,
        headers: {
          "WWW-Authenticate":
            'Bearer resource_metadata="https://mcp.ashbyhq.com/.well-known/oauth-protected-resource", scope="openid mcp offline_access"',
        },
      });
    }

    if (
      url === "https://mcp.ashbyhq.com/.well-known/oauth-protected-resource" ||
      url === "https://mcp.ashbyhq.com/.well-known/oauth-protected-resource/mcp/v1"
    ) {
      return Response.json({
        resource: "https://mcp.ashbyhq.com/mcp/v1",
        authorization_servers: ["https://mcp-auth.ashbyhq.com/oidc"],
        scopes_supported: ["openid", "mcp", "offline_access"],
        bearer_methods_supported: ["header"],
      });
    }

    if (
      url === "https://mcp-auth.ashbyhq.com/.well-known/oauth-authorization-server/oidc" ||
      url === "https://mcp-auth.ashbyhq.com/oidc/.well-known/openid-configuration"
    ) {
      return Response.json({
        issuer: "https://mcp-auth.ashbyhq.com/oidc",
        authorization_endpoint: "https://mcp-auth.ashbyhq.com/oidc/auth",
        token_endpoint: "https://mcp-auth.ashbyhq.com/oidc/token",
        registration_endpoint: "https://mcp-auth.ashbyhq.com/oidc/reg",
        code_challenge_methods_supported: ["S256"],
        grant_types_supported: ["implicit", "authorization_code", "refresh_token"],
        response_types_supported: ["code id_token", "code", "id_token", "none"],
        scopes_supported: ["openid", "mcp", "offline_access"],
        token_endpoint_auth_methods_supported: [
          "client_secret_basic",
          "client_secret_jwt",
          "client_secret_post",
          "private_key_jwt",
          "none",
        ],
        authorization_response_iss_parameter_supported: true,
      });
    }

    if (url === "https://mcp-auth.ashbyhq.com/oidc/reg" && init?.method === "POST") {
      capturedDcrBody = JSON.parse(String(init.body)) as Record<string, unknown>;
      return Response.json(
        {
          client_id: "ashby-dcr-client-1",
          redirect_uris: [redirectUri],
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          token_endpoint_auth_method: "none",
        },
        { status: 201 },
      );
    }

    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  };

  try {
    const created = await manager.createConnector({
      providerId: "ashby",
      presetId: "ashby-oauth",
    });
    expect(created.status).toBe("requires_auth");
    expect(created.url).toBe("https://mcp.ashbyhq.com/mcp/v1");

    const record = await store.get(created.id);
    expect(record).not.toBeNull();

    const start = await beginOAuthAuthorization({
      record: record!,
      redirectUri,
      store,
      stateRegistry,
      fetchFn: mockFetch,
    });

    expect(start.status).toBe("redirect");
    if (start.status !== "redirect") {
      throw new Error("Expected redirect status");
    }
    expect(capturedDcrBody).toMatchObject({
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: "none",
      scope: "openid mcp offline_access",
    });

    const authUrl = new URL(start.authorizationUrl);
    expect(`${authUrl.origin}${authUrl.pathname}`).toBe(
      "https://mcp-auth.ashbyhq.com/oidc/auth",
    );
    expect(authUrl.searchParams.get("client_id")).toBe("ashby-dcr-client-1");
    expect(authUrl.searchParams.get("code_challenge_method")).toBe("S256");
    expect(authUrl.searchParams.get("scope")).toBe("openid mcp offline_access");
    expect(authUrl.searchParams.get("resource")).toBe(
      "https://mcp.ashbyhq.com/mcp/v1",
    );
    expect(authUrl.searchParams.get("state")).toBe(start.state);
  } finally {
    stateRegistry.dispose();
    await manager.disposeAll();
  }
});

it("resolves CIMD metadata URL safely from env without enabling non-HTTPS localhost URLs", () => {
  const prevExplicit = process.env.MCP_OAUTH_CLIENT_METADATA_URL;
  const prevPublic = process.env.API_PUBLIC_URL;
  try {
    delete process.env.MCP_OAUTH_CLIENT_METADATA_URL;
    process.env.API_PUBLIC_URL = "http://localhost:4000";
    expect(getOAuthClientMetadataUrl()).toBeUndefined();

    process.env.API_PUBLIC_URL = "https://api.satyaki.app";
    expect(getOAuthClientMetadataUrl()).toBe(
      "https://api.satyaki.app/api/connectors/oauth/client-metadata.json",
    );

    process.env.MCP_OAUTH_CLIENT_METADATA_URL =
      "https://cdn.satyaki.app/oauth/client-metadata.json";
    expect(getOAuthClientMetadataUrl()).toBe(
      "https://cdn.satyaki.app/oauth/client-metadata.json",
    );

    process.env.MCP_OAUTH_CLIENT_METADATA_URL = "http://insecure.example.com/meta.json";
    expect(getOAuthClientMetadataUrl()).toBe(
      "https://api.satyaki.app/api/connectors/oauth/client-metadata.json",
    );
  } finally {
    if (prevExplicit === undefined) delete process.env.MCP_OAUTH_CLIENT_METADATA_URL;
    else process.env.MCP_OAUTH_CLIENT_METADATA_URL = prevExplicit;
    if (prevPublic === undefined) delete process.env.API_PUBLIC_URL;
    else process.env.API_PUBLIC_URL = prevPublic;
  }
});

it("completes Vercel MCP OAuth using CIMD without DCR and persists encrypted tokens", async () => {
  const store = new MemoryMcpConnectionStore();
  const stateRegistry = new OAuthPendingStateRegistry({ ttlMs: 60_000, maxEntries: 8 });
  const manager = new McpConnectorManager({ store });
  const clientMetadataUrl =
    "https://api.satyaki.app/api/connectors/oauth/client-metadata.json";
  const redirectUri = "https://api.satyaki.app/api/connectors/oauth/callback";
  let dcrCalled = false;
  let tokenRequestParams: URLSearchParams | null = null;

  const mockFetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (
      url === "https://mcp.vercel.com/.well-known/oauth-protected-resource" ||
      url === "https://mcp.vercel.com/.well-known/oauth-protected-resource/"
    ) {
      return Response.json({
        resource: "https://mcp.vercel.com/",
        authorization_servers: ["https://vercel.com"],
        scopes_supported: ["openid"],
      });
    }

    if (
      url === "https://vercel.com/.well-known/oauth-authorization-server" ||
      url === "https://vercel.com/.well-known/openid-configuration"
    ) {
      return Response.json({
        issuer: "https://vercel.com",
        authorization_endpoint: "https://vercel.com/oauth/authorize",
        token_endpoint: "https://vercel.com/api/login/oauth/token",
        registration_endpoint: "https://vercel.com/api/login/oauth/register",
        code_challenge_methods_supported: ["S256"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        response_types_supported: ["code"],
        scopes_supported: ["openid", "email", "offline_access", "profile"],
        token_endpoint_auth_methods_supported: ["client_secret_post", "none"],
        client_id_metadata_document_supported: true,
      });
    }

    if (url.includes("/oauth/register")) {
      dcrCalled = true;
      return new Response("DCR should not be called when CIMD is active", {
        status: 500,
      });
    }

    if (
      url === "https://vercel.com/api/login/oauth/token" &&
      init?.method === "POST"
    ) {
      tokenRequestParams = new URLSearchParams(String(init.body));
      return Response.json({
        access_token: "vcp_oauth_access_token_test",
        refresh_token: "vcp_oauth_refresh_token_test",
        token_type: "Bearer",
        expires_in: 3600,
        scope: "openid offline_access",
      });
    }

    return new Response(`Unexpected URL: ${url}`, { status: 404 });
  };

  try {
    const created = await manager.createConnector({
      providerId: "vercel",
      presetId: "vercel-oauth",
    });
    expect(created.status).toBe("requires_auth");
    expect(created.url).toBe("https://mcp.vercel.com/");

    const record = await store.get(created.id);
    expect(record).not.toBeNull();

    const start = await beginOAuthAuthorization({
      record: record!,
      redirectUri,
      clientMetadataUrl,
      store,
      stateRegistry,
      fetchFn: mockFetch,
    });

    expect(dcrCalled).toBe(false);
    expect(start.status).toBe("redirect");
    if (start.status !== "redirect") {
      throw new Error("Expected redirect status");
    }

    const authUrl = new URL(start.authorizationUrl);
    expect(`${authUrl.origin}${authUrl.pathname}`).toBe(
      "https://vercel.com/oauth/authorize",
    );
    expect(authUrl.searchParams.get("client_id")).toBe(clientMetadataUrl);
    expect(authUrl.searchParams.get("redirect_uri")).toBe(redirectUri);
    expect(authUrl.searchParams.get("code_challenge_method")).toBe("S256");
    expect(authUrl.searchParams.get("scope")).toBe("openid offline_access");
    expect(authUrl.searchParams.get("resource")).toBe("https://mcp.vercel.com/");
    expect(authUrl.searchParams.get("state")).toBe(start.state);

    const finished = await finishOAuthAuthorization({
      state: start.state,
      code: "vercel-auth-code-123",
      store,
      stateRegistry,
      fetchFn: mockFetch,
    });

    expect(finished.status).toBe("connected");
    expect(tokenRequestParams).not.toBeNull();
    expect(tokenRequestParams!.get("grant_type")).toBe("authorization_code");
    expect(tokenRequestParams!.get("client_id")).toBe(clientMetadataUrl);
    expect(tokenRequestParams!.get("code")).toBe("vercel-auth-code-123");
    expect(tokenRequestParams!.get("redirect_uri")).toBe(redirectUri);
    expect(tokenRequestParams!.get("resource")).toBe("https://mcp.vercel.com/");
    expect(tokenRequestParams!.get("code_verifier")).toBeTruthy();

    const persistedSecrets = readSecretsFromRecord(finished);
    expect(persistedSecrets.oauthTokens?.access_token).toBe(
      "vcp_oauth_access_token_test",
    );
    expect(persistedSecrets.oauthTokens?.refresh_token).toBe(
      "vcp_oauth_refresh_token_test",
    );
    expect(persistedSecrets.oauthCodeVerifier).toBeUndefined();
    expect(JSON.stringify(stripSecretsForPublic(finished))).not.toContain(
      "vcp_oauth_access_token_test",
    );
  } finally {
    stateRegistry.dispose();
    await manager.disposeAll();
  }
});

it("keeps team and project discovery tools when ranking large tool catalogs", () => {
  const manyTools: Record<string, { description?: string }> = {};
  for (let i = 0; i < 25; i++) {
    manyTools[`deployment_action_${i}`] = {
      description: `Check deployment status and runtime errors ${i}`,
    };
  }
  manyTools.list_teams = { description: "List accessible teams" };
  manyTools.list_projects = { description: "List projects for a team" };
  manyTools.open_deployments = { description: "Open deployments view" };
  manyTools.get_runtime_errors = { description: "Get runtime errors" };

  const selected = selectRelevantMcpTools(
    manyTools,
    "Check the latest deployment status and runtime errors for my project",
    16,
  );
  expect(Object.keys(selected)).toContain("list_teams");
  expect(Object.keys(selected)).toContain("list_projects");
});
