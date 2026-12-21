import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { JSONSchema7 } from "ai";
import { formatMcpToolOutput, unwrapMcpContentBlocks } from "./core/result.js";
import * as mcp from "./index.js";
import { startLoopbackTestMcpServer } from "./testing.js";

describe("@satyaki/mcp Step 3 behavior contract", () => {
  it("exposes all expected public runtime exports from index and testing", () => {
    const requiredExports = [
      "MCP_CONNECTOR_CATALOG",
      "getCatalogItem",
      "findPresetOption",
      "checkIpSafety",
      "assertSafeMcpUrl",
      "assertSafeMcpHttpTarget",
      "DEFAULT_ALLOWED_STDIO_COMMANDS",
      "assertSafeStdioSpec",
      "encryptJson",
      "decryptJson",
      "decryptJsonWithKeyStatus",
      "scrubMcpSecret",
      "toConnectorSlug",
      "publicMcpToolName",
      "McpReauthRequiredError",
      "getPreconfiguredOAuthClientInfo",
      "getOAuthClientMetadataUrl",
      "normalizeOAuthScopeString",
      "createSlackCompatibleOAuthFetch",
      "OAuthPendingStateRegistry",
      "createPersistedOAuthProvider",
      "beginOAuthAuthorization",
      "finishOAuthAuthorization",
      "stripSecretsForPublic",
      "readSecretsFromRecord",
      "readSecretsWithMigrationStatus",
      "writeSecretsToRecord",
      "MemoryMcpConnectionStore",
      "FileMcpConnectionStore",
      "buildScrubbedStdioEnv",
      "resolveMongoSrvConnectionString",
      "resolveStdioArgs",
      "createTimeoutSignal",
      "buildHttpAuthHeaders",
      "openMcpClient",
      "McpConnectorManager",
      "selectRelevantMcpTools",
      "resolveAiSdkToolName",
      "findMatchingMcpToolName",
      "buildAiSdkMcpTools",
    ] as const;

    for (const key of requiredExports) {
      expect(mcp[key]).toBeDefined();
    }
    expect(typeof startLoopbackTestMcpServer).toBe("function");
  });

  it("locks full catalog metadata, preset ids, transports, urls, commands, and envKeys", () => {
    const summary = mcp.MCP_CONNECTOR_CATALOG.map((item) => ({
      providerId: item.providerId,
      category: item.category,
      defaultTransport: item.defaultTransport,
      defaultUrl: item.defaultUrl,
      supportedAuthModes: item.supportedAuthModes,
      docsUrl: item.docsUrl,
      presets: item.presets.map((p) => ({
        id: p.id,
        transport: p.transport,
        authMode: p.authMode,
        url: p.url,
        command: p.command,
        args: p.args,
        envKeys: p.envKeys?.map((e) => ({
          key: e.key,
          required: e.required,
          secret: e.secret,
        })),
        requiresOAuthClientCredentials: p.requiresOAuthClientCredentials,
        defaultOAuthScopesCount: p.defaultOAuthScopes?.length ?? 0,
      })),
    }));

    expect(summary).toEqual([
      {
        providerId: "database",
        category: "data",
        defaultTransport: "stdio",
        defaultUrl: undefined,
        supportedAuthModes: ["stdio"],
        docsUrl: "https://github.com/mongodb-js/mongodb-mcp-server",
        presets: [
          {
            id: "mongodb-official",
            transport: "stdio",
            authMode: "stdio",
            url: undefined,
            command: "npx",
            args: ["-y", "mongodb-mcp-server@latest", "--readOnly"],
            envKeys: [{ key: "MDB_MCP_CONNECTION_STRING", required: true, secret: true }],
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "postgres-mcp",
            transport: "stdio",
            authMode: "stdio",
            url: undefined,
            command: "npx",
            args: ["-y", "@modelcontextprotocol/server-postgres", "${DATABASE_URI}"],
            envKeys: [{ key: "DATABASE_URI", required: true, secret: true }],
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
        ],
      },
      {
        providerId: "notion",
        category: "productivity",
        defaultTransport: "http",
        defaultUrl: "https://mcp.notion.com/mcp",
        supportedAuthModes: ["oauth", "stdio", "token"],
        docsUrl: "https://developers.notion.com/docs/mcp",
        presets: [
          {
            id: "notion-oauth",
            transport: "http",
            authMode: "oauth",
            url: "https://mcp.notion.com/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "notion-token-stdio",
            transport: "stdio",
            authMode: "stdio",
            url: undefined,
            command: "npx",
            args: ["-y", "@notionhq/notion-mcp-server"],
            envKeys: [{ key: "NOTION_TOKEN", required: true, secret: true }],
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
        ],
      },
      {
        providerId: "linear",
        category: "engineering",
        defaultTransport: "http",
        defaultUrl: "https://mcp.linear.app/mcp",
        supportedAuthModes: ["oauth", "token"],
        docsUrl: "https://linear.app/docs/mcp",
        presets: [
          {
            id: "linear-oauth",
            transport: "http",
            authMode: "oauth",
            url: "https://mcp.linear.app/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "linear-token",
            transport: "http",
            authMode: "token",
            url: "https://mcp.linear.app/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
        ],
      },
      {
        providerId: "slack",
        category: "communication",
        defaultTransport: "http",
        defaultUrl: "https://mcp.slack.com/mcp",
        supportedAuthModes: ["oauth", "token"],
        docsUrl: "https://docs.slack.dev/ai/mcp-server",
        presets: [
          {
            id: "slack-oauth",
            transport: "http",
            authMode: "oauth",
            url: "https://mcp.slack.com/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: true,
            defaultOAuthScopesCount: 17,
          },
          {
            id: "slack-token",
            transport: "http",
            authMode: "token",
            url: "https://mcp.slack.com/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
        ],
      },
      {
        providerId: "figma",
        category: "design",
        defaultTransport: "http",
        defaultUrl: "https://mcp.figma.com/mcp",
        supportedAuthModes: ["oauth", "headers", "token"],
        docsUrl: "https://help.figma.com/hc/en-us/articles/32132100833559",
        presets: [
          {
            id: "figma-oauth",
            transport: "http",
            authMode: "oauth",
            url: "https://mcp.figma.com/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "figma-desktop",
            transport: "http",
            authMode: "headers",
            url: "http://127.0.0.1:3845/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "figma-token",
            transport: "http",
            authMode: "token",
            url: "https://mcp.figma.com/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
        ],
      },
      {
        providerId: "github",
        category: "engineering",
        defaultTransport: "http",
        defaultUrl: "https://api.githubcopilot.com/mcp/",
        supportedAuthModes: ["token", "oauth"],
        docsUrl: "https://github.com/github/github-mcp-server",
        presets: [
          {
            id: "github-pat",
            transport: "http",
            authMode: "token",
            url: "https://api.githubcopilot.com/mcp/",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "github-oauth",
            transport: "http",
            authMode: "oauth",
            url: "https://api.githubcopilot.com/mcp/",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
        ],
      },
      {
        providerId: "firecrawl",
        category: "data",
        defaultTransport: "http",
        defaultUrl: "https://mcp.firecrawl.dev/v2/mcp",
        supportedAuthModes: ["headers", "oauth", "token", "stdio"],
        docsUrl: "https://docs.firecrawl.dev/mcp-server",
        presets: [
          {
            id: "firecrawl-keyless",
            transport: "http",
            authMode: "headers",
            url: "https://mcp.firecrawl.dev/v2/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "firecrawl-oauth",
            transport: "http",
            authMode: "oauth",
            url: "https://mcp.firecrawl.dev/v2/mcp-oauth",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "firecrawl-token",
            transport: "http",
            authMode: "token",
            url: "https://mcp.firecrawl.dev/v2/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "firecrawl-stdio",
            transport: "stdio",
            authMode: "stdio",
            url: undefined,
            command: "npx",
            args: ["-y", "firecrawl-mcp"],
            envKeys: [{ key: "FIRECRAWL_API_KEY", required: true, secret: true }],
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
        ],
      },
      {
        providerId: "himalayas",
        category: "data",
        defaultTransport: "http",
        defaultUrl: "https://mcp.himalayas.app/mcp",
        supportedAuthModes: ["headers", "oauth"],
        docsUrl: "https://himalayas.app/docs/remote-jobs-mcp",
        presets: [
          {
            id: "himalayas-public",
            transport: "http",
            authMode: "headers",
            url: "https://mcp.himalayas.app/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "himalayas-oauth",
            transport: "http",
            authMode: "oauth",
            url: "https://mcp.himalayas.app/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
        ],
      },
      {
        providerId: "ashby",
        category: "productivity",
        defaultTransport: "http",
        defaultUrl: "https://mcp.ashbyhq.com/mcp/v1",
        supportedAuthModes: ["oauth"],
        docsUrl: "https://docs.ashbyhq.com/ashby-mcp-server-beta",
        presets: [
          {
            id: "ashby-oauth",
            transport: "http",
            authMode: "oauth",
            url: "https://mcp.ashbyhq.com/mcp/v1",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 3,
          },
        ],
      },
      {
        providerId: "vercel",
        category: "engineering",
        defaultTransport: "http",
        defaultUrl: "https://mcp.vercel.com",
        supportedAuthModes: ["oauth"],
        docsUrl: "https://vercel.com/docs/agent-resources/vercel-mcp",
        presets: [
          {
            id: "vercel-oauth",
            transport: "http",
            authMode: "oauth",
            url: "https://mcp.vercel.com",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 2,
          },
        ],
      },
      {
        providerId: "custom",
        category: "custom",
        defaultTransport: "http",
        defaultUrl: undefined,
        supportedAuthModes: ["oauth", "token", "headers", "stdio"],
        docsUrl: undefined,
        presets: [
          {
            id: "custom-http",
            transport: "http",
            authMode: "headers",
            url: "https://example.com/mcp",
            command: undefined,
            args: undefined,
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
          {
            id: "custom-stdio",
            transport: "stdio",
            authMode: "stdio",
            url: undefined,
            command: "npx",
            args: ["-y", "@modelcontextprotocol/server-everything"],
            envKeys: undefined,
            requiresOAuthClientCredentials: undefined,
            defaultOAuthScopesCount: 0,
          },
        ],
      },
    ]);
  });

  it("locks loopback MCP server tool registration, input schema, and output shape", async () => {
    const server = await startLoopbackTestMcpServer();
    const client = new Client({ name: "contract-check", version: "0.1.0" }, { capabilities: {} });
    const transport = new StreamableHTTPClientTransport(new URL(server.url));

    try {
      await client.connect(transport);
      const list = await client.listTools();
      expect(list.tools.map((t) => t.name)).toEqual(["list_collections"]);
      const toolDef = list.tools[0]!;
      expect(toolDef.inputSchema).toMatchObject({
        type: "object",
        properties: {
          query: { type: "string" },
        },
      });

      const call = await client.callTool({
        name: "list_collections",
        arguments: { query: "active" },
      });
      const textBlock = (call.content as Array<{ type: string; text: string }>)[0]!;
      expect(textBlock.type).toBe("text");
      expect(JSON.parse(textBlock.text)).toEqual({
        collections: ["users", "orders"],
        query: "active",
      });
    } finally {
      await client.close().catch(() => {});
      await transport.close().catch(() => {});
      await server.close();
    }
  });

  it("locks Slack OAuth fetch normalization, Postgres stdio args, GitHub compaction, and AI SDK schema/output shapes", async () => {
    // 1. Slack OAuth error + nested authed_user normalization
    const wrappedErr = mcp.createSlackCompatibleOAuthFetch(async () =>
      new Response(JSON.stringify({ ok: false, error: "invalid_scope" }), { status: 200 }),
    );
    const errRes = await wrappedErr("https://slack.com/api/oauth.v2.user.access");
    expect(errRes.status).toBe(400);
    expect(await errRes.json()).toMatchObject({ error: "invalid_scope" });

    // Non-Slack URL passes straight through
    const passThrough = mcp.createSlackCompatibleOAuthFetch(
      async () => new Response("plain", { status: 202 }),
    );
    const passthroughRes = await passThrough("https://mcp.linear.app/token");
    expect(passthroughRes.status).toBe(202);
    expect(await passthroughRes.text()).toBe("plain");

    // 2. Postgres ${DATABASE_URI} arg substitution + secret env scrubbing
    expect(
      mcp.resolveStdioArgs(
        ["-y", "@modelcontextprotocol/server-postgres", "${DATABASE_URI}"],
        { DATABASE_URI: "postgres://user:pass@localhost:5432/app" },
      ),
    ).toEqual(["-y", "@modelcontextprotocol/server-postgres", "postgres://user:pass@localhost:5432/app"]);
    expect(() =>
      mcp.resolveStdioArgs(["${DATABASE_URI}"], {}),
    ).toThrow("Missing required environment variable 'DATABASE_URI'");

    const scrubbedEnv = mcp.buildScrubbedStdioEnv({ DATABASE_URI: "postgres://local/db" });
    expect(scrubbedEnv.DATABASE_URI).toBe("postgres://local/db");

    // 3. GitHub URI-template compaction + AI SDK ToolSet shape & output
    const fakeClient = {
      listTools: async () => ({
        tools: [
          {
            name: "search_repositories",
            description: "Search GitHub repos",
            inputSchema: {
              type: "object",
              properties: {
                q: { type: "string", description: "Search query" },
                optionalCount: { anyOf: [{ type: "integer" }, { type: "null" }] },
              },
              required: ["q", "nonexistent_ignored"],
            },
          },
        ],
      }),
      callTool: async () => ({
        content: [
          {
            type: "text",
            text: JSON.stringify({
              name: "satyaki",
              html_url: "https://github.com/org/satyaki",
              profile_url: "https://github.com/org",
              issues_url: "https://api.github.com/repos/org/satyaki/issues{/number}",
              commits_url: "https://api.github.com/repos/org/satyaki/commits{/sha}",
            }),
          },
        ],
      }),
      close: async () => {},
    };

    const manager = new mcp.McpConnectorManager({
      store: new mcp.MemoryMcpConnectionStore(),
      openClient: async () => ({
        client: fakeClient as never,
        transport: {} as never,
        close: async () => {},
        getRecentStderr: () => "",
      }),
    });

    try {
      const gh = await manager.createConnector({
        providerId: "github",
        presetId: "github-pat",
        bearerToken: "ghp_contract_secret_1234",
      });
      const toolkit = await mcp.buildAiSdkMcpTools({
        manager,
        connectorIds: [gh.id],
      });

      const toolEntry = toolkit.tools.search_repositories!;
      expect(toolEntry).toBeDefined();
      const jsonSchemaValue = (toolEntry.inputSchema as unknown as { jsonSchema: JSONSchema7 })
        .jsonSchema;
      expect(jsonSchemaValue).toEqual({
        type: "object",
        properties: {
          q: { type: "string", description: "Search query" },
          optionalCount: { type: "integer" },
        },
        required: ["q"],
      });

      const exec = toolEntry.execute as unknown as (
        args: Record<string, unknown>,
        opts: { toolCallId: string; messages: never[] },
      ) => Promise<unknown>;
      const output = await exec(
        { q: "satyaki" },
        { toolCallId: `c_${crypto.randomUUID()}`, messages: [] },
      );
      expect(output).toEqual({
        name: "satyaki",
        html_url: "https://github.com/org/satyaki",
        profile_url: "https://github.com/org",
      });
    } finally {
      await manager.disposeAll();
    }
  });

  it("enforces zero circular imports, zero cross-integration imports, and centralized env/logging", () => {
    const srcRoot = resolve(dirname(import.meta.path));
    const walkTs = (dir: string): string[] => {
      const files: string[] = [];
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          files.push(...walkTs(full));
        } else if (full.endsWith(".ts") && !full.endsWith(".test.ts")) {
          files.push(full);
        }
      }
      return files;
    };

    const files = walkTs(srcRoot);
    const graph = new Map<string, string[]>();
    const crossIntegration: string[] = [];
    const rogueEnvReads: string[] = [];
    const rogueConsoleLogs: string[] = [];

    for (const file of files) {
      const rel = relative(srcRoot, file).replace(/\\/g, "/");
      const content = readFileSync(file, "utf8");
      const deps: string[] = [];

      if (
        (content.includes("process.env") || content.includes("Bun.env")) &&
        rel !== "core/config.ts"
      ) {
        rogueEnvReads.push(rel);
      }
      if (/console\.(log|warn|error|info|debug)\b/.test(content) && rel !== "core/logger.ts") {
        rogueConsoleLogs.push(rel);
      }

      for (const match of content.matchAll(
        /(?:import|export)\s+(?:type\s+)?[\s\S]*?\sfrom\s+["'](\.[^"']+)["']/g,
      )) {
        const target = resolve(dirname(file), match[1]!.replace(/\.js$/, ".ts"));
        deps.push(target);
        const relTarget = relative(srcRoot, target).replace(/\\/g, "/");
        if (rel.startsWith("integrations/") && relTarget.startsWith("integrations/")) {
          const fromMod = rel.split("/")[1];
          const toMod = relTarget.split("/")[1];
          if (fromMod !== toMod) {
            crossIntegration.push(`${rel} -> ${relTarget}`);
          }
        }
      }
      graph.set(file, deps);
    }

    const visiting = new Set<string>();
    const visited = new Set<string>();
    const cycles: string[] = [];
    const dfs = (node: string, stack: string[]) => {
      visiting.add(node);
      for (const next of graph.get(node) ?? []) {
        if (visiting.has(next)) {
          cycles.push(
            [...stack, next]
              .map((p) => relative(srcRoot, p).replace(/\\/g, "/"))
              .join(" -> "),
          );
        } else if (!visited.has(next) && graph.has(next)) {
          dfs(next, [...stack, next]);
        }
      }
      visiting.delete(node);
      visited.add(node);
    };

    for (const file of files) {
      if (!visited.has(file)) dfs(file, [file]);
    }

    expect(cycles).toEqual([]);
    expect(crossIntegration).toEqual([]);
    expect(rogueEnvReads).toEqual([]);
    expect(rogueConsoleLogs).toEqual([]);
  });

  it("boots runtime from registry, honors custom registry wiring, preserves crypto error causes, and guards result formatting", async () => {
    const filteredIntegrations = mcp.ALL_INTEGRATIONS.map((entry) =>
      entry.id === "slack" ? { ...entry, isEnabled: () => false } : entry,
    );
    const snapshot = mcp.buildIntegrationRegistry(filteredIntegrations);
    expect(snapshot.catalog.some((item) => item.providerId === "slack")).toBe(false);
    expect(snapshot.catalog.some((item) => item.providerId === "firecrawl")).toBe(true);
    expect(snapshot.catalog.some((item) => item.providerId === "himalayas")).toBe(true);
    expect(snapshot.catalog.some((item) => item.providerId === "ashby")).toBe(true);
    expect(snapshot.catalog.some((item) => item.providerId === "vercel")).toBe(true);

    const runtime = mcp.createMcpServerRuntime({
      store: new mcp.MemoryMcpConnectionStore(),
      registry: snapshot,
    });
    expect(runtime.registry).toBe(snapshot);
    expect(runtime.manager.registry).toBe(snapshot);
    await expect(
      runtime.manager.createConnector({ providerId: "slack" }),
    ).rejects.toThrow("Unknown MCP provider: slack");
    await runtime.dispose();

    // Error cause propagation on decryption failure
    try {
      mcp.decryptJson(
        { v: 1, iv: "bad", tag: "bad", ciphertext: "bad" },
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      );
      throw new Error("Expected decryptJson to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(mcp.McpConfigurationError);
      expect((error as Error).cause).toBeDefined();
    }

    // Skips redundant JSON.parse when no secret scrubbing occurred and bounds recursive unwrapping
    const rawObj = { ok: true, nested: { count: 2 } };
    const formatted = formatMcpToolOutput(rawObj);
    expect(formatted.modelOutput).toBe(rawObj);

    let deepWrapped: unknown = "leaf";
    for (let i = 0; i < 10; i++) {
      deepWrapped = { content: deepWrapped };
    }
    expect(unwrapMcpContentBlocks(deepWrapped)).toEqual({ content: "leaf" });
  });
});
