import { describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { McpToolCallEvent } from "@satyaki/types";
import { z } from "zod";
import {
  buildAiSdkMcpTools,
  McpConnectorManager,
  MemoryMcpConnectionStore,
  readSecretsFromRecord,
} from "./index.js";

describe("@satyaki/mcp pool lifecycle & loopback integration", () => {
  it("deduplicates concurrent connects, evicts LRU, and closes idle connections", async () => {
    let openCalls = 0;
    let closeCalls = 0;
    const closedIds: string[] = [];

    const manager = new McpConnectorManager({
      store: new MemoryMcpConnectionStore(),
      maxConnections: 2,
      idleTtlMs: 120,
      openClient: async ({ record }) => {
        openCalls += 1;
        await Bun.sleep(20);
        const fakeClient = {
          listTools: async () => ({ tools: [] }),
          callTool: async () => ({ content: [{ type: "text", text: "ok" }] }),
          close: async () => {},
        } as unknown as Client;

        return {
          client: fakeClient,
          transport: {} as never,
          close: async () => {
            closeCalls += 1;
            closedIds.push(record.id);
          },
          getRecentStderr: () => "",
        };
      },
    });

    try {
      const c1 = await manager.createConnector({
        providerId: "notion",
        authMode: "token",
        url: "https://mcp.notion.com/mcp",
        bearerToken: "ntn_123456",
      });
      const c2 = await manager.createConnector({
        providerId: "linear",
        authMode: "token",
        url: "https://mcp.linear.app/mcp",
        bearerToken: "lin_api_123456",
      });
      const c3 = await manager.createConnector({
        providerId: "github",
        authMode: "token",
        url: "https://api.githubcopilot.com/mcp/",
        bearerToken: "ghp_1234567890",
      });

      // 5 concurrent connects to c1 must open only 1 connection
      await Promise.all(
        Array.from({ length: 5 }, () => manager.ensureConnected(c1.id)),
      );
      expect(openCalls).toBe(1);
      expect(manager.activeConnectionCount).toBe(1);

      // Adding c2 and c3 exceeds maxConnections=2 -> evicts oldest (c1)
      await manager.ensureConnected(c2.id);
      await manager.ensureConnected(c3.id);
      await Bun.sleep(10);
      expect(manager.activeConnectionCount).toBe(2);
      expect(closedIds).toContain(c1.id);

      // Idle TTL expires remaining 2 connections automatically
      await Bun.sleep(180);
      expect(manager.activeConnectionCount).toBe(0);
      expect(closeCalls).toBeGreaterThanOrEqual(3);
    } finally {
      await manager.disposeAll();
    }
  });

  it("discovers tools, executes AI SDK tools, streams events, and cleans up against a real loopback MCP server", async () => {
    const mcpServer = new McpServer({
      name: "test-notion-mock",
      version: "1.0.0",
    });

    mcpServer.registerTool(
      "search_pages",
      {
        description: "Search Notion pages by query",
        inputSchema: {
          query: z.string().describe("Search query"),
        },
      },
      async ({ query }) => ({
        content: [
          {
            type: "text",
            text: JSON.stringify({ matches: [`Result for: ${query}`] }),
          },
        ],
      }),
    );

    mcpServer.registerTool(
      "failing_tool",
      {
        description: "Always fails for error testing",
      },
      async () => ({
        isError: true,
        content: [{ type: "text", text: "Simulated upstream failure" }],
      }),
    );

    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
    });
    await mcpServer.connect(transport);

    let seenAuthHeader: string | null = null;
    const httpServer = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(req) {
        seenAuthHeader = req.headers.get("authorization");
        return transport.handleRequest(req);
      },
    });

    const manager = new McpConnectorManager({
      store: new MemoryMcpConnectionStore(),
      idleTtlMs: 30_000,
    });

    try {
      const created = await manager.createConnector({
        providerId: "notion",
        name: "Test Notion",
        transport: "http",
        authMode: "token",
        url: `http://127.0.0.1:${httpServer.port}/mcp`,
        bearerToken: "secret_token_abc",
      });

      const synced = await manager.refreshConnector(created.id);
      expect(synced.status).toBe("connected");
      expect(synced.toolCount).toBe(2);
      expect(seenAuthHeader as string | null).toBe("Bearer secret_token_abc");

      const events: McpToolCallEvent[] = [];
      const toolkit = await buildAiSdkMcpTools({
        manager,
        connectorIds: [created.id],
        onToolEvent: (ev) => events.push(ev),
      });

      const searchToolName = Object.keys(toolkit.tools).find((k) =>
        k.endsWith("search_pages"),
      );
      const failToolName = Object.keys(toolkit.tools).find((k) =>
        k.endsWith("failing_tool"),
      );
      expect(searchToolName).toBeDefined();
      expect(failToolName).toBeDefined();

      const searchTool = toolkit.tools[searchToolName!]!;
      const runSearch = searchTool.execute as unknown as (
        input: Record<string, unknown>,
        options: { toolCallId: string; messages: never[] },
      ) => Promise<unknown>;
      const result = await runSearch(
        { query: "architecture" },
        { toolCallId: "call_1", messages: [] },
      );

      expect(JSON.stringify(result)).toContain("Result for: architecture");
      expect(events.map((e) => e.status)).toEqual(["calling", "done"]);

      const failTool = toolkit.tools[failToolName!]!;
      const runFail = failTool.execute as unknown as (
        input: Record<string, unknown>,
        options: { toolCallId: string; messages: never[] },
      ) => Promise<unknown>;
      await expect(
        runFail({}, { toolCallId: "call_2", messages: [] }),
      ).rejects.toThrow("Simulated upstream failure");
      expect(events.map((e) => e.status)).toEqual([
        "calling",
        "done",
        "calling",
        "error",
      ]);

      // Cancellation via AbortSignal emits error cleanly without hanging
      const abortController = new AbortController();
      abortController.abort(new Error("User stopped generation"));
      const runAbort = searchTool.execute as unknown as (
        input: Record<string, unknown>,
        options: { toolCallId: string; messages: never[]; abortSignal: AbortSignal },
      ) => Promise<unknown>;
      await expect(
        runAbort(
          { query: "aborted" },
          {
            toolCallId: "call_3",
            messages: [],
            abortSignal: abortController.signal,
          },
        ),
      ).rejects.toThrow();
      expect(events.map((e) => e.status)).toEqual([
        "calling",
        "done",
        "calling",
        "error",
        "calling",
        "error",
      ]);

      await manager.deleteConnector(created.id);
      expect(manager.activeConnectionCount).toBe(0);
    } finally {
      await manager.disposeAll();
      await transport.close().catch(() => {});
      await mcpServer.close().catch(() => {});
      httpServer.stop(true);
    }
  });

  it("preserves dynamically registered OAuth client info and PKCE verifier across startOAuth -> completeOAuth", async () => {
    const store = new MemoryMcpConnectionStore();
    const tokenRequests: URLSearchParams[] = [];

    const mockFetch = (async (input: string | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.includes("/.well-known/oauth-protected-resource")) {
        return new Response(
          JSON.stringify({
            resource: "https://mcp.notion.example/mcp",
            authorization_servers: ["https://auth.notion.example"],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.includes("/.well-known/oauth-authorization-server")) {
        return new Response(
          JSON.stringify({
            issuer: "https://auth.notion.example",
            authorization_endpoint: "https://auth.notion.example/authorize",
            token_endpoint: "https://auth.notion.example/token",
            registration_endpoint: "https://auth.notion.example/register",
            response_types_supported: ["code"],
            grant_types_supported: ["authorization_code", "refresh_token"],
            code_challenge_methods_supported: ["S256"],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url === "https://auth.notion.example/register") {
        return new Response(
          JSON.stringify({
            client_id: "dyn_client_notion_123",
            client_name: "Satyaki AI",
            redirect_uris: ["http://localhost:4000/api/connectors/oauth/callback"],
            token_endpoint_auth_method: "none",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url === "https://auth.notion.example/token") {
        const bodyText =
          typeof init?.body === "string"
            ? init.body
            : init?.body instanceof URLSearchParams
              ? init.body.toString()
              : "";
        tokenRequests.push(new URLSearchParams(bodyText));
        return new Response(
          JSON.stringify({
            access_token: "notion_access_token_xyz",
            token_type: "Bearer",
            expires_in: 3600,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const manager = new McpConnectorManager({
      store,
      fetchFn: mockFetch,
      openClient: async () => ({
        client: {
          listTools: async () => ({
            tools: [{ name: "search", description: "Search workspace" }],
          }),
          callTool: async () => ({ content: [] }),
          close: async () => {},
        } as unknown as Client,
        transport: {} as never,
        close: async () => {},
        getRecentStderr: () => "",
      }),
    });

    try {
      const created = await manager.createConnector({
        providerId: "notion",
        name: "Notion OAuth Test",
        transport: "http",
        authMode: "oauth",
        url: "https://mcp.notion.example/mcp",
      });

      const startResult = await manager.startOAuth(
        created.id,
        "http://localhost:4000/api/connectors/oauth/callback",
      );
      expect(startResult.status).toBe("redirect");
      if (startResult.status !== "redirect") {
        throw new Error("Expected redirect status");
      }

      // Regression check: startOAuth must NOT wipe oauthClientInfo / oauthCodeVerifier
      const storedAfterStart = await store.get(created.id);
      expect(storedAfterStart).not.toBeNull();
      const secretsAfterStart = readSecretsFromRecord(storedAfterStart!);
      expect(secretsAfterStart.oauthClientInfo?.client_id).toBe(
        "dyn_client_notion_123",
      );
      expect(secretsAfterStart.oauthCodeVerifier).toBeTruthy();

      // Exchanging the callback code must succeed using the persisted client_id + code_verifier
      const connected = await manager.completeOAuth(
        startResult.state,
        "auth_code_456",
      );
      expect(connected.status).toBe("connected");
      expect(connected.toolCount).toBe(1);
      expect(tokenRequests.length).toBe(1);
      expect(tokenRequests[0]?.get("client_id")).toBe("dyn_client_notion_123");
      expect(tokenRequests[0]?.get("code")).toBe("auth_code_456");
      expect(tokenRequests[0]?.get("code_verifier")).toBeTruthy();
    } finally {
      await manager.disposeAll();
    }
  });
});
