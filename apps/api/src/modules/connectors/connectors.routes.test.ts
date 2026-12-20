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

      // 3. Stream /api/compare with enabledConnectors -> emits mcp_tool_call events
      const compareRes = await testApp.fetch(
        new Request("http://localhost/api/compare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: "List available collections in my database",
            enabledConnectors: [connectorId],
          }),
        }),
      );
      expect(compareRes.status).toBe(200);
      const sseText = await compareRes.text();
      expect(sseText).toContain("event: mcp_tool_call");
      expect(sseText).toContain('"status":"calling"');
      expect(sseText).toContain('"status":"done"');
      expect(sseText).toContain("list_collections");
      expect(sseText.match(/event: model_done/g)).toHaveLength(1);
      expect(sseText).toContain("event: done");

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
});
