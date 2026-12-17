import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";

export interface LoopbackMcpServerHandle {
  url: string;
  close: () => Promise<void>;
}

export async function startLoopbackTestMcpServer(): Promise<LoopbackMcpServerHandle> {
  const mcpServer = new McpServer({
    name: "satyaki-test-mcp",
    version: "1.0.0",
  });

  mcpServer.registerTool(
    "list_collections",
    {
      description: "List collections in test database",
      inputSchema: {
        query: z.string().optional(),
      },
    },
    async ({ query }) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify({
            collections: ["users", "orders"],
            query: query ?? null,
          }),
        },
      ],
    }),
  );

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: () => crypto.randomUUID(),
  });
  await mcpServer.connect(transport);

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (req) => transport.handleRequest(req),
  });

  return {
    url: `http://127.0.0.1:${server.port}/mcp`,
    async close() {
      await transport.close().catch(() => {});
      await mcpServer.close().catch(() => {});
      server.stop(true);
    },
  };
}
