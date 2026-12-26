import { describe, expect, it } from "bun:test";
import { McpConnectorManager, MemoryMcpConnectionStore } from "@satyaki/mcp";
import { startLoopbackTestMcpServer } from "@satyaki/mcp/testing";
import type { McpConnectionPublic, McpConnectorCatalogItem } from "@satyaki/types";
import { createApp } from "../../app.js";

describe("MCP Connectors API routes & streaming compare integration", () => {
  it("lists catalog, manages CRUD lifecycle, discovers live MCP tools, streams mcp_tool_call events, and redacts secrets", async () => {
    const loopback = await startLoopbackTestMcpServer();
    const mcpManager = new McpConnectorManager({
      store: new MemoryMcpConnectionStore(),
    });
    const testApp = createApp({ mcpManager });

    const previousMock = process.env.MOCK_STREAM;
    process.env.MOCK_STREAM = "true";

    try {
      // 1. Catalog includes all requested official providers
      const catalogRes = await testApp.fetch(
        new Request("http://localhost/api/connectors/catalog"),
      );
      expect(catalogRes.status).toBe(200);
      const catalogJson = (await catalogRes.json()) as {
        catalog: McpConnectorCatalogItem[];
      };
      expect(catalogJson.catalog.some((c) => c.providerId === "database")).toBe(true);
      expect(catalogJson.catalog.some((c) => c.providerId === "slack")).toBe(true);
      expect(catalogJson.catalog.some((c) => c.providerId === "figma")).toBe(true);
      expect(catalogJson.catalog.some((c) => c.providerId === "notion")).toBe(true);
      expect(catalogJson.catalog.some((c) => c.providerId === "linear")).toBe(true);
      expect(catalogJson.catalog.some((c) => c.providerId === "github")).toBe(true);
      expect(catalogJson.catalog.some((c) => c.providerId === "firecrawl")).toBe(true);
      expect(catalogJson.catalog.some((c) => c.providerId === "himalayas")).toBe(true);
      expect(catalogJson.catalog.some((c) => c.providerId === "ashby")).toBe(true);
      expect(catalogJson.catalog.some((c) => c.providerId === "vercel")).toBe(true);

      // 2. Create & auto-discover tools on live loopback MCP server
      const createRes = await testApp.fetch(
        new Request("http://localhost/api/connectors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            providerId: "github",
            name: "Test GitHub Server",
            transport: "http",
            authMode: "token",
            url: loopback.url,
            bearerToken: "ghp_super_secret_token_value",
          }),
        }),
      );
      expect(createRes.status).toBe(201);
      const createdJson = (await createRes.json()) as {
        connector: McpConnectionPublic;
      };
      expect(createdJson.connector.status).toBe("connected");
      expect(createdJson.connector.toolCount).toBe(1);
      expect(createdJson.connector.hasCredentials).toBe(true);
      expect(JSON.stringify(createdJson)).not.toContain(
        "ghp_super_secret_token_value",
      );

      const connectorId = createdJson.connector.id;

      // 3. Stream /api/chat with enabledConnectors -> emits UIMessageStream MCP tool events
      const chatRes = await testApp.fetch(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [
              {
                id: "u1",
                role: "user",
                parts: [
                  {
                    type: "text",
                    text: "List available collections in my database",
                  },
                ],
              },
            ],
            enabledConnectors: [connectorId],
          }),
        }),
      );
      expect(chatRes.status).toBe(200);
      const sseText = await chatRes.text();
      expect(sseText).toContain('"type":"data-mcp-tool-call"');
      expect(sseText).toContain('"status":"calling"');
      expect(sseText).toContain('"status":"done"');
      expect(sseText).toContain("list_collections");
      expect(sseText).toContain('"type":"finish"');

      // 4. Patch toggle disabled
      const patchRes = await testApp.fetch(
        new Request(`http://localhost/api/connectors/${connectorId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled: false }),
        }),
      );
      expect(patchRes.status).toBe(200);
      const patched = (await patchRes.json()) as {
        connector: McpConnectionPublic;
      };
      expect(patched.connector.enabled).toBe(false);

      // 5. Delete
      const delRes = await testApp.fetch(
        new Request(`http://localhost/api/connectors/${connectorId}`, {
          method: "DELETE",
        }),
      );
      expect(delRes.status).toBe(200);
      expect(mcpManager.activeConnectionCount).toBe(0);
    } finally {
      if (previousMock === undefined) {
        delete process.env.MOCK_STREAM;
      } else {
        process.env.MOCK_STREAM = previousMock;
      }
      await mcpManager.disposeAll();
      await loopback.close();
    }
  });

  it("connects a keyless Firecrawl MCP connector without credentials", async () => {
    const loopback = await startLoopbackTestMcpServer();
    const mcpManager = new McpConnectorManager({
      store: new MemoryMcpConnectionStore(),
    });
    const testApp = createApp({ mcpManager });

    try {
      const firecrawlRes = await testApp.fetch(
        new Request("http://localhost/api/connectors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            providerId: "firecrawl",
            presetId: "firecrawl-keyless",
            name: "Firecrawl Keyless",
            transport: "http",
            authMode: "headers",
            url: loopback.url,
          }),
        }),
      );
      expect(firecrawlRes.status).toBe(201);
      const firecrawlJson = (await firecrawlRes.json()) as {
        connector: McpConnectionPublic;
      };
      expect(firecrawlJson.connector.providerId).toBe("firecrawl");
      expect(firecrawlJson.connector.status).toBe("connected");
      expect(firecrawlJson.connector.toolCount).toBe(1);
      expect(firecrawlJson.connector.hasCredentials).toBe(false);

      const delRes = await testApp.fetch(
        new Request(`http://localhost/api/connectors/${firecrawlJson.connector.id}`, {
          method: "DELETE",
        }),
      );
      expect(delRes.status).toBe(200);
      expect(mcpManager.activeConnectionCount).toBe(0);
    } finally {
      await mcpManager.disposeAll();
      await loopback.close();
    }
  });

  it("connects a keyless Himalayas MCP connector without credentials", async () => {
    const loopback = await startLoopbackTestMcpServer();
    const mcpManager = new McpConnectorManager({
      store: new MemoryMcpConnectionStore(),
    });
    const testApp = createApp({ mcpManager });

    try {
      const createRes = await testApp.fetch(
        new Request("http://localhost/api/connectors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            providerId: "himalayas",
            presetId: "himalayas-public",
            name: "Himalayas Remote Jobs (Public)",
            transport: "http",
            authMode: "headers",
            url: loopback.url,
          }),
        }),
      );
      expect(createRes.status).toBe(201);
      const createdJson = (await createRes.json()) as {
        connector: McpConnectionPublic;
      };
      expect(createdJson.connector.providerId).toBe("himalayas");
      expect(createdJson.connector.status).toBe("connected");
      expect(createdJson.connector.toolCount).toBe(1);
      expect(createdJson.connector.hasCredentials).toBe(false);

      const delRes = await testApp.fetch(
        new Request(`http://localhost/api/connectors/${createdJson.connector.id}`, {
          method: "DELETE",
        }),
      );
      expect(delRes.status).toBe(200);
      expect(mcpManager.activeConnectionCount).toBe(0);
    } finally {
      await mcpManager.disposeAll();
      await loopback.close();
    }
  });

  it("registers an Ashby OAuth MCP connector in requires_auth state without exposing credentials", async () => {
    const mcpManager = new McpConnectorManager({
      store: new MemoryMcpConnectionStore(),
    });
    const testApp = createApp({ mcpManager });

    try {
      const catalogRes = await testApp.fetch(
        new Request("http://localhost/api/connectors/catalog"),
      );
      expect(catalogRes.status).toBe(200);
      const catalogJson = (await catalogRes.json()) as {
        catalog: McpConnectorCatalogItem[];
      };
      const ashbyCatalog = catalogJson.catalog.find((c) => c.providerId === "ashby");
      expect(ashbyCatalog?.defaultUrl).toBe("https://mcp.ashbyhq.com/mcp/v1");
      expect(ashbyCatalog?.presets.map((p) => p.id)).toEqual(["ashby-oauth"]);

      const createRes = await testApp.fetch(
        new Request("http://localhost/api/connectors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            providerId: "ashby",
            presetId: "ashby-oauth",
          }),
        }),
      );
      expect(createRes.status).toBe(201);
      const createdJson = (await createRes.json()) as {
        connector: McpConnectionPublic;
      };
      expect(createdJson.connector.providerId).toBe("ashby");
      expect(createdJson.connector.presetId).toBe("ashby-oauth");
      expect(createdJson.connector.transport).toBe("http");
      expect(createdJson.connector.authMode).toBe("oauth");
      expect(createdJson.connector.url).toBe("https://mcp.ashbyhq.com/mcp/v1");
      expect(createdJson.connector.status).toBe("requires_auth");
      expect(createdJson.connector.hasCredentials).toBe(false);

      const delRes = await testApp.fetch(
        new Request(`http://localhost/api/connectors/${createdJson.connector.id}`, {
          method: "DELETE",
        }),
      );
      expect(delRes.status).toBe(200);
      expect(mcpManager.activeConnectionCount).toBe(0);
    } finally {
      await mcpManager.disposeAll();
    }
  });

  it("serves CIMD client metadata JSON and registers a Vercel OAuth MCP connector cleanly", async () => {
    const mcpManager = new McpConnectorManager({
      store: new MemoryMcpConnectionStore(),
    });
    const testApp = createApp({ mcpManager });

    try {
      const metadataRes = await testApp.fetch(
        new Request("http://localhost/api/connectors/oauth/client-metadata.json", {
          headers: {
            "x-forwarded-proto": "https",
            "x-forwarded-host": "api.satyaki.app",
          },
        }),
      );
      expect(metadataRes.status).toBe(200);
      expect(metadataRes.headers.get("cache-control")).toContain("max-age=3600");
      expect(await metadataRes.json()).toEqual({
        client_id:
          "https://api.satyaki.app/api/connectors/oauth/client-metadata.json",
        client_name: "Satyaki AI",
        client_uri: "https://api.satyaki.app",
        redirect_uris: ["https://api.satyaki.app/api/connectors/oauth/callback"],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      });

      const catalogRes = await testApp.fetch(
        new Request("http://localhost/api/connectors/catalog"),
      );
      expect(catalogRes.status).toBe(200);
      const catalogJson = (await catalogRes.json()) as {
        catalog: McpConnectorCatalogItem[];
      };
      const vercelCatalog = catalogJson.catalog.find((c) => c.providerId === "vercel");
      expect(vercelCatalog?.defaultUrl).toBe("https://mcp.vercel.com");
      expect(vercelCatalog?.presets.map((p) => p.id)).toEqual(["vercel-oauth"]);

      const createRes = await testApp.fetch(
        new Request("http://localhost/api/connectors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            providerId: "vercel",
            presetId: "vercel-oauth",
          }),
        }),
      );
      expect(createRes.status).toBe(201);
      const createdJson = (await createRes.json()) as {
        connector: McpConnectionPublic;
      };
      expect(createdJson.connector.providerId).toBe("vercel");
      expect(createdJson.connector.presetId).toBe("vercel-oauth");
      expect(createdJson.connector.transport).toBe("http");
      expect(createdJson.connector.authMode).toBe("oauth");
      expect(createdJson.connector.url).toBe("https://mcp.vercel.com/");
      expect(createdJson.connector.status).toBe("requires_auth");
      expect(createdJson.connector.hasCredentials).toBe(false);

      const delRes = await testApp.fetch(
        new Request(`http://localhost/api/connectors/${createdJson.connector.id}`, {
          method: "DELETE",
        }),
      );
      expect(delRes.status).toBe(200);
      expect(mcpManager.activeConnectionCount).toBe(0);
    } finally {
      await mcpManager.disposeAll();
    }
  });
});
