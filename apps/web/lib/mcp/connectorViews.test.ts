import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  McpConnectionPublic,
  McpConnectorCatalogItem,
} from "@satyaki/types";
import {
  ConnectedMcpRow,
  ConnectorSection,
  ConnectorSetupForm,
  UnconnectedMcpRow,
} from "../../components/gemini/modals/connectors";
import {
  buildConnectorCreatePayload,
  formatConnectorSubtitle,
  groupCatalogBySections,
  splitConnectorPresets,
} from "./connectorViews";

const SAMPLE_CATALOG: McpConnectorCatalogItem[] = [
  {
    providerId: "notion",
    name: "Notion",
    description: "Search pages and databases.",
    category: "productivity",
    defaultTransport: "http",
    supportedAuthModes: ["oauth"],
    presets: [
      {
        id: "notion-oauth",
        label: "Notion Cloud MCP",
        description: "OAuth MCP",
        transport: "http",
        authMode: "oauth",
        url: "https://mcp.notion.com/mcp",
      },
    ],
  },
  {
    providerId: "slack",
    name: "Slack (Official)",
    description: "Search messages and channels.",
    category: "communication",
    defaultTransport: "http",
    supportedAuthModes: ["oauth"],
    presets: [
      {
        id: "slack-oauth",
        label: "Slack Official MCP",
        description: "OAuth MCP",
        transport: "http",
        authMode: "oauth",
        url: "https://mcp.slack.com/mcp",
        requiresOAuthClientCredentials: true,
      },
    ],
  },
  {
    providerId: "github",
    name: "GitHub (Official)",
    description: "Repos and pull requests.",
    category: "engineering",
    defaultTransport: "http",
    supportedAuthModes: ["token"],
    presets: [],
  },
  {
    providerId: "custom",
    name: "Custom MCP",
    description: "Connect any MCP server.",
    category: "custom",
    defaultTransport: "stdio",
    supportedAuthModes: ["stdio"],
    presets: [
      {
        id: "custom-stdio",
        label: "Custom Stdio",
        description: "Local MCP",
        transport: "stdio",
        authMode: "stdio",
        command: "npx",
        args: ["-y", "example-mcp"],
        envKeys: [
          {
            key: "API_TOKEN",
            label: "API Token",
            placeholder: "tok_...",
            required: true,
            secret: true,
          },
        ],
      },
    ],
  },
];

const SAMPLE_CONNECTOR: McpConnectionPublic = {
  id: "mcp_gh",
  providerId: "github",
  name: "GitHub",
  slug: "github",
  transport: "http",
  authMode: "token",
  hasCredentials: true,
  enabled: true,
  status: "connected",
  tools: [
    {
      name: "search_code",
      publicName: "mcp__github__search_code",
      description: "Search repository code",
    },
  ],
  toolCount: 1,
  createdAt: "2026-12-11T00:00:00Z",
  updatedAt: "2026-12-11T00:00:00Z",
};

describe("connectorViews and modular connector UI", () => {
  test("groupCatalogBySections buckets items by category, hides connected single-instance providers, and keeps custom connectable", () => {
    const customConnector: McpConnectionPublic = {
      ...SAMPLE_CONNECTOR,
      id: "mcp_custom",
      providerId: "custom",
      name: "My Custom MCP",
      slug: "my-custom",
    };

    const sections = groupCatalogBySections(SAMPLE_CATALOG, [
      SAMPLE_CONNECTOR,
      customConnector,
    ]);

    expect(sections.map((s) => s.id)).toEqual(["workspace", "developer"]);
    expect(sections[0]?.items.map((i) => i.providerId)).toEqual([
      "notion",
      "slack",
    ]);
    expect(sections[1]?.items.map((i) => i.providerId)).toEqual(["custom"]);

    const filtered = groupCatalogBySections(SAMPLE_CATALOG, [], {
      query: "notion",
    });
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.items.map((i) => i.providerId)).toEqual(["notion"]);

    const unknownCategoryItem = {
      ...SAMPLE_CATALOG[0]!,
      providerId: "custom" as const,
      category: "future-category" as McpConnectorCatalogItem["category"],
    };
    const withUnknown = groupCatalogBySections([unknownCategoryItem], []);
    expect(withUnknown).toHaveLength(1);
    expect(withUnknown[0]?.id).toBe("developer");
  });

  test("formatConnectorSubtitle formats status and singular/plural tool count", () => {
    expect(formatConnectorSubtitle(SAMPLE_CONNECTOR)).toBe(
      "Connected · 1 tool",
    );
    expect(
      formatConnectorSubtitle({
        ...SAMPLE_CONNECTOR,
        status: "requires_auth",
        toolCount: 0,
        transport: "http",
      }),
    ).toBe("Auth needed · Remote MCP");
  });

  test("buildConnectorCreatePayload validates required env/OAuth credentials and builds clean payloads", () => {
    const slackItem = SAMPLE_CATALOG[1]!;
    const missingOAuth = buildConnectorCreatePayload({
      catalogItem: slackItem,
      preset: slackItem.presets[0]!,
      isServerOAuthPreconfigured: false,
      name: "Slack",
      url: "https://mcp.slack.com/mcp",
      command: "",
      args: "",
      token: "",
      oauthClientId: "",
      oauthClientSecret: "",
      oauthScopes: "",
      headers: "",
      env: {},
    });
    expect(missingOAuth.ok).toBe(false);

    const preconfiguredOAuth = buildConnectorCreatePayload({
      catalogItem: slackItem,
      preset: slackItem.presets[0]!,
      isServerOAuthPreconfigured: true,
      name: "Slack Team",
      url: "https://mcp.slack.com/mcp",
      command: "",
      args: "",
      token: "",
      oauthClientId: "",
      oauthClientSecret: "",
      oauthScopes: "channels:read",
      headers: "",
      env: {},
    });
    expect(preconfiguredOAuth).toEqual({
      ok: true,
      payload: {
        providerId: "slack",
        presetId: "slack-oauth",
        name: "Slack Team",
        transport: "http",
        authMode: "oauth",
        url: "https://mcp.slack.com/mcp",
        oauthScopes: "channels:read",
        enabled: true,
        testOnCreate: false,
      },
    });

    const customItem = SAMPLE_CATALOG[3]!;
    const missingEnv = buildConnectorCreatePayload({
      catalogItem: customItem,
      preset: customItem.presets[0]!,
      isServerOAuthPreconfigured: false,
      name: "",
      url: "",
      command: "npx",
      args: "-y example-mcp --flag",
      token: "",
      oauthClientId: "",
      oauthClientSecret: "",
      oauthScopes: "",
      headers: "",
      env: { API_TOKEN: "   " },
    });
    expect(missingEnv).toEqual({ ok: false, error: "API Token is required." });

    const validStdio = buildConnectorCreatePayload({
      catalogItem: customItem,
      preset: customItem.presets[0]!,
      isServerOAuthPreconfigured: false,
      name: "",
      url: "",
      command: " npx ",
      args: " -y example-mcp --flag ",
      token: "",
      oauthClientId: "",
      oauthClientSecret: "",
      oauthScopes: "",
      headers: "",
      env: { API_TOKEN: " secret_123 " },
    });
      expect(validStdio).toEqual({
      ok: true,
      payload: {
        providerId: "custom",
        presetId: "custom-stdio",
        name: "Custom Stdio",
        transport: "stdio",
        authMode: "stdio",
        command: "npx",
        args: ["-y", "example-mcp", "--flag"],
        env: { API_TOKEN: "secret_123" },
        enabled: true,
        testOnCreate: true,
      },
    });

    const firecrawlItem: McpConnectorCatalogItem = {
      providerId: "firecrawl",
      name: "Firecrawl",
      description: "Scrape, search, and crawl the web.",
      category: "data",
      defaultTransport: "http",
      defaultUrl: "https://mcp.firecrawl.dev/v2/mcp",
      supportedAuthModes: ["headers", "oauth", "token", "stdio"],
      presets: [
        {
          id: "firecrawl-keyless",
          label: "Hosted Keyless (No API key)",
          description: "Keyless Streamable HTTP MCP",
          transport: "http",
          authMode: "headers",
          url: "https://mcp.firecrawl.dev/v2/mcp",
        },
      ],
    };
    const firecrawlKeyless = buildConnectorCreatePayload({
      catalogItem: firecrawlItem,
      preset: firecrawlItem.presets[0]!,
      isServerOAuthPreconfigured: false,
      name: "Firecrawl Keyless",
      url: "https://mcp.firecrawl.dev/v2/mcp",
      command: "",
      args: "",
      token: "",
      oauthClientId: "",
      oauthClientSecret: "",
      oauthScopes: "",
      headers: "",
      env: {},
    });
    expect(firecrawlKeyless).toEqual({
      ok: true,
      payload: {
        providerId: "firecrawl",
        presetId: "firecrawl-keyless",
        name: "Firecrawl Keyless",
        transport: "http",
        authMode: "headers",
        url: "https://mcp.firecrawl.dev/v2/mcp",
        enabled: true,
        testOnCreate: true,
      },
    });

    const himalayasItem: McpConnectorCatalogItem = {
      providerId: "himalayas",
      name: "Himalayas",
      description: "Search remote jobs, companies, and salary benchmarks.",
      category: "data",
      defaultTransport: "http",
      defaultUrl: "https://mcp.himalayas.app/mcp",
      supportedAuthModes: ["headers", "oauth"],
      presets: [
        {
          id: "himalayas-public",
          label: "Himalayas Remote Jobs (Public)",
          description: "Stateless Streamable HTTP MCP",
          transport: "http",
          authMode: "headers",
          url: "https://mcp.himalayas.app/mcp",
        },
      ],
    };
    const himalayasPublic = buildConnectorCreatePayload({
      catalogItem: himalayasItem,
      preset: himalayasItem.presets[0]!,
      isServerOAuthPreconfigured: false,
      name: "Himalayas Remote Jobs (Public)",
      url: "https://mcp.himalayas.app/mcp",
      command: "",
      args: "",
      token: "",
      oauthClientId: "",
      oauthClientSecret: "",
      oauthScopes: "",
      headers: "",
      env: {},
    });
    expect(himalayasPublic).toEqual({
      ok: true,
      payload: {
        providerId: "himalayas",
        presetId: "himalayas-public",
        name: "Himalayas Remote Jobs (Public)",
        transport: "http",
        authMode: "headers",
        url: "https://mcp.himalayas.app/mcp",
        enabled: true,
        testOnCreate: true,
      },
    });
  });

  test("ConnectorSection, ConnectedMcpRow, and UnconnectedMcpRow render responsive shadcn markup", () => {
    const html = renderToStaticMarkup(
      createElement(ConnectorSection, {
        title: "Workspace & Design",
        isFocused: false,
        onToggleFocus: () => {},
        children: [
          createElement(ConnectedMcpRow, {
            key: "conn",
            connector: SAMPLE_CONNECTOR,
            isOauthBusy: false,
            isRefreshing: false,
            isBusy: false,
            onOAuth: () => {},
            onRefresh: () => {},
            onDelete: () => {},
            onToggleEnabled: () => {},
          }),
          createElement(UnconnectedMcpRow, {
            key: "unconn",
            item: SAMPLE_CATALOG[0]!,
            onConnect: () => {},
          }),
        ],
      }),
    );

    expect(html).toContain("Workspace &amp; Design");
    expect(html).toContain("sm:grid-cols-2");
    expect(html).toContain("GitHub");
    expect(html).toContain("Connected · 1 tool");
    expect(html).toContain("Notion");
    expect(html).toContain("Search pages and databases.");

    const formHtml = renderToStaticMarkup(
      createElement(ConnectorSetupForm, {
        catalogItem: SAMPLE_CATALOG[0]!,
        oauthCallbackUrl: "https://api.example.com/oauth/callback",
        isServerOAuthPreconfigured: false,
        isSubmitting: false,
        onCancel: () => {},
        onError: () => {},
        onSubmit: async () => {},
      }),
    );
    expect(formHtml).toContain("<form");
    expect(formHtml).toContain('type="submit"');
    expect(formHtml).toContain("Save &amp; Authorize");
  });

  test("splitConnectorPresets separates OAuth from secret-key presets and ConnectorSetupForm omits OAuth when excludeOAuthPresets is set", () => {
    const mixedItem: McpConnectorCatalogItem = {
      providerId: "linear",
      name: "Linear",
      description: "Query issues and cycles.",
      category: "engineering",
      defaultTransport: "http",
      defaultUrl: "https://mcp.linear.app/mcp",
      supportedAuthModes: ["oauth", "token"],
      presets: [
        {
          id: "linear-oauth",
          label: "Linear Cloud MCP (OAuth)",
          description: "OAuth 2.1",
          transport: "http",
          authMode: "oauth",
          url: "https://mcp.linear.app/mcp",
        },
        {
          id: "linear-token",
          label: "Linear API Key (Bearer)",
          description: "API Key",
          transport: "http",
          authMode: "token",
          url: "https://mcp.linear.app/mcp",
          tokenPlaceholder: "lin_api_...",
        },
      ],
    };

    const split = splitConnectorPresets(mixedItem);
    expect(split.oauthPreset?.id).toBe("linear-oauth");
    expect(split.nonOAuthPresets.map((p) => p.id)).toEqual(["linear-token"]);

    const secretKeyFormHtml = renderToStaticMarkup(
      createElement(ConnectorSetupForm, {
        catalogItem: mixedItem,
        oauthCallbackUrl: "https://api.example.com/oauth/callback",
        isServerOAuthPreconfigured: false,
        isSubmitting: false,
        excludeOAuthPresets: true,
        onCancel: () => {},
        onError: () => {},
        onSubmit: async () => {},
      }),
    );
    expect(secretKeyFormHtml).toContain("Access / API Token");
    expect(secretKeyFormHtml).toContain("Save &amp; Connect");
    expect(secretKeyFormHtml).not.toContain("Linear Cloud MCP (OAuth)");
    expect(secretKeyFormHtml).not.toContain("Save &amp; Authorize");
  });
});
