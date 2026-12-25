import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { Elysia } from "elysia";
import { McpConnectorManager, MemoryMcpConnectionStore } from "@satyaki/mcp";
import {
  buildOAuthCallbackRedirectUri,
  buildOAuthClientMetadataDocument,
  renderOAuthPopupHtml,
} from "./oauth-callback.js";
import { createConnectorsRoutes } from "./routes.js";

let previousPublicUrl: string | undefined;
let previousMetadataUrl: string | undefined;

beforeEach(() => {
  previousPublicUrl = process.env.API_PUBLIC_URL;
  previousMetadataUrl = process.env.MCP_OAUTH_CLIENT_METADATA_URL;
  delete process.env.API_PUBLIC_URL;
  delete process.env.MCP_OAUTH_CLIENT_METADATA_URL;
});

afterEach(() => {
  if (previousPublicUrl === undefined) delete process.env.API_PUBLIC_URL;
  else process.env.API_PUBLIC_URL = previousPublicUrl;
  if (previousMetadataUrl === undefined)
    delete process.env.MCP_OAUTH_CLIENT_METADATA_URL;
  else process.env.MCP_OAUTH_CLIENT_METADATA_URL = previousMetadataUrl;
});

describe("OAuth public callback origin", () => {
  const cases: Array<{
    name: string;
    url: string;
    headers?: Record<string, string>;
    origin: string;
  }> = [
    {
      name: "direct HTTP",
      url: "http://localhost:4000/",
      origin: "http://localhost:4000",
    },
    {
      name: "direct HTTPS",
      url: "https://api.example.com/",
      origin: "https://api.example.com",
    },
    {
      name: "forwarded scheme without a forwarded host",
      url: "http://api.example.com/",
      headers: { "x-forwarded-proto": "https, http" },
      origin: "https://api.example.com",
    },
    {
      name: "forwarded host without a forwarded scheme",
      url: "https://internal.example.com/",
      headers: { "x-forwarded-host": "api.example.com:8443" },
      origin: "https://api.example.com:8443",
    },
    {
      name: "both forwarded headers",
      url: "http://localhost:4000/",
      headers: {
        "x-forwarded-host": "api.example.com, internal.example.com",
        "x-forwarded-proto": "https, http",
      },
      origin: "https://api.example.com",
    },
    {
      name: "invalid forwarded scheme",
      url: "https://api.example.com/",
      headers: { "x-forwarded-proto": "javascript" },
      origin: "https://api.example.com",
    },
  ];

  for (const { name, url, headers, origin } of cases) {
    it(`resolves ${name} consistently for metadata and callbacks`, () => {
      const request = new Request(url, { headers });
      const expectedCallback = `${origin}/api/connectors/oauth/callback`;
      expect(buildOAuthCallbackRedirectUri(request)).toBe(expectedCallback);
      expect(buildOAuthClientMetadataDocument(request).redirect_uris).toEqual([
        expectedCallback,
      ]);
    });
  }

  it("preserves configured public URL and explicit callback origin precedence", () => {
    const request = new Request("http://internal.example.com/", {
      headers: { "x-forwarded-proto": "https" },
    });
    expect(
      buildOAuthCallbackRedirectUri(request, "https://override.example.com"),
    ).toBe("https://override.example.com/api/connectors/oauth/callback");
    process.env.API_PUBLIC_URL = "https://canonical.example.com";
    expect(
      buildOAuthCallbackRedirectUri(request, "https://override.example.com"),
    ).toBe("https://canonical.example.com/api/connectors/oauth/callback");
    expect(buildOAuthClientMetadataDocument(request).redirect_uris).toEqual([
      "https://canonical.example.com/api/connectors/oauth/callback",
    ]);
  });

  it("serves the same HTTPS callback used by OAuth start behind a TLS proxy", async () => {
    const publicOrigin = "https://api.example.com";
    process.env.MCP_OAUTH_CLIENT_METADATA_URL = `${publicOrigin}/api/connectors/oauth/client-metadata.json`;
    const manager = new McpConnectorManager({
      store: new MemoryMcpConnectionStore(),
    });
    const app = new Elysia({ prefix: "/api" }).use(
      createConnectorsRoutes(manager),
    );
    const startOAuth = spyOn(manager, "startOAuth").mockImplementation(
      async (_id, redirectUri) => ({
        status: "redirect" as const,
        authorizationUrl: "https://auth.example.com/authorize",
        state: "test-state",
        callbackOrigin: new URL(redirectUri).origin,
      }),
    );

    try {
      const connector = await manager.createConnector({
        providerId: "vercel",
        presetId: "vercel-oauth",
      });
      const headers = { "x-forwarded-proto": "https" };
      const response = await app.handle(
        new Request(
          "http://api.example.com/api/connectors/oauth/client-metadata.json",
          { headers },
        ),
      );
      expect(response.status).toBe(200);
      const metadata = (await response.json()) as ReturnType<
        typeof buildOAuthClientMetadataDocument
      >;
      const expectedCallback = `${publicOrigin}/api/connectors/oauth/callback`;
      expect(metadata.client_id).toBe(
        process.env.MCP_OAUTH_CLIENT_METADATA_URL,
      );
      expect(metadata.client_uri).toBe(publicOrigin);
      expect(metadata.redirect_uris).toEqual([expectedCallback]);

      for (const body of [{ callbackOrigin: publicOrigin }, {}]) {
        const startResponse = await app.handle(
          new Request(
            `http://api.example.com/api/connectors/${connector.id}/oauth/start`,
            {
              method: "POST",
              headers: { ...headers, "content-type": "application/json" },
              body: JSON.stringify(body),
            },
          ),
        );
        expect(startResponse.status).toBe(200);
        expect(startOAuth).toHaveBeenLastCalledWith(
          connector.id,
          expectedCallback,
        );
      }
    } finally {
      startOAuth.mockRestore();
      await manager.disposeAll();
    }
  });

  it("escapes script-breakout payloads inside renderOAuthPopupHtml", async () => {
    const res = renderOAuthPopupHtml({
      ok: false,
      message: "</script><script>alert(1)</script>",
    });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).not.toContain("</script><script>");
    expect(html).toContain("\\u003c/script\\u003e");
  });
});
