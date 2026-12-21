# `@satyaki/mcp`

Modular MCP Connector Hub, OAuth 2.1 Engine, Encrypted Credential Store, and AI SDK Tool Bridge for Satyaki AI.

## Folder Structure

```text
packages/mcp/src/
  index.ts                   # Public package entry point (re-exports runtime, registry, server, core)
  server.ts                  # Boots McpConnectorManager + enabled integrations snapshot
  registry.ts                # Central list of all integrations (the only module importing all integrations)
  testing.ts                 # Ephemeral loopback MCP server (@satyaki/mcp/testing) for tests
  catalog/database.ts        # Shared database provider metadata
  core/
    types.ts                 # Shared integration, store, transport, OAuth, and toolkit contracts
    concurrency.ts           # Bounded concurrent work with ordered settled results
    config.ts                # Single env loader and validator (Bun.env)
    integration.ts           # Shared McpIntegration factory
    errors.ts                # Typed errors, auth detection, and secret-safe error helpers
    redact.ts                # Regex & literal secret scrubbing
    logger.ts                # Centralized redacted logger
    crypto.ts                # Cached-key AES-256-GCM encryption, Web random helpers, Bun SHA-256
    security.ts              # SSRF URL/IPv4/IPv6/DNS guards and stdio executable allowlist
    http.ts                  # Timeout composition, HTTP auth headers, scope normalization
    schema.ts                # JSON Schema normalization for AI SDK compatibility
    result.ts                # Content block unwrapping, compaction hook execution, bounded truncation
  integrations/
    slack/                   # Slack Official MCP presets + OAuth token/error normalization adapter
    notion/                  # Notion Cloud OAuth + @notionhq/notion-mcp-server stdio presets
    linear/                  # Linear Cloud OAuth + Bearer API key presets
    firecrawl/               # Firecrawl Keyless HTTP, OAuth 2.1, Bearer API key, and local npx presets
    himalayas/               # Himalayas Remote Jobs stateless Streamable HTTP (Public & OAuth 2.1 PKCE) presets
    ashby/                   # Ashby Recruiting MCP Streamable HTTP (OAuth 2.1 PKCE + DCR) preset
    vercel/                  # Vercel official Streamable HTTP MCP (OAuth 2.1 PKCE + CIMD / DCR) preset
    postgres/                # PostgreSQL stdio MCP preset
    mongodb/                 # MongoDB Official stdio preset + parallel mongodb+srv:// DNS/TXT resolver
    github/                  # GitHub Remote PAT/OAuth presets + API URI-template output compactor
    figma/                   # Figma OAuth, Desktop local HTTP, and Bearer token presets
    custom/                  # Custom Streamable HTTP/SSE and allowlisted stdio presets
  storage/
    file-store.ts            # Serializes file-store requests and manages the worker lifetime
    file-store-worker.ts     # Owns the indexed records and atomically replaces the JSON snapshot
  runtime/
    store.ts                 # Memory store and public/encrypted record conversion
    naming.ts                # Bounded collision-safe tool slugs (`mcp__<slug>__<tool>`)
    stdio.ts                 # Scrubbed stdio environment builder, `${VAR}` arg expansion, stderr ring buffer
    transport.ts             # Unified Stdio / Streamable HTTP / SSE connection lifecycle
    oauth-state.ts           # Bounded TTL cache for in-flight PKCE OAuth state tokens
    oauth-provider.ts        # @modelcontextprotocol/sdk OAuthClientProvider backed by encrypted store
    oauth.ts                 # Shared OAuth runtime, PKCE begin/finish flows
    connector-records.ts          # Connector create/patch record builders
    client-tools.ts            # Bounded paginated tool discovery & tool call execution
    pool.ts                  # Public connector manager: records, OAuth, discovery, tool execution
    connection-pool.ts       # Active connections, shared handshakes, LRU/idle eviction, invalidation
    connector-client.ts      # Credential migration, OAuth setup, transport opening, secret scrubbing
    tool-ranking.ts          # Prompt-relevance tool cap (<= 16 tools) & prefix disambiguation
    ai-tools.ts              # AI SDK v7 ToolSet builder (`buildAiSdkMcpTools`)
```

## How to Add a New Integration

1. **Add provider ID (if introducing a new top-level UI provider):**
   Update `McpProviderId` in `packages/types/src/index.ts`, API schema validation, and web provider icons.
2. **Create `src/integrations/<name>/`:**
   - `catalog.ts`: Catalog metadata (`Omit<McpConnectorCatalogItem, "presets">`) and `McpConnectorPresetOption[]` presets.
   - `types.ts` *(optional)*: Provider-specific response or helper types when used by `client.ts`.
   - `client.ts` *(optional)*: Only if the provider needs runtime hooks (`adaptOAuthFetch`, `prepareStdioEnv`, or `compactToolOutput`). Do not import from any other `src/integrations/*` folder.
   - `index.ts`: Export `<name>Integration` built with `createCatalogIntegration(...)`.
3. **Register it in one line inside `src/registry.ts`:**
   Import `<name>Integration` and append it to `ALL_INTEGRATIONS`.
4. **Verify:**
   Run `bun test packages/mcp` and `bun run --filter=@satyaki/mcp check-types` (`contract.test.ts` enforces zero circular imports and zero cross-integration imports).

## Environment Variables

### Core / Runtime
| Variable | Purpose | Default / Notes |
| --- | --- | --- |
| `MCP_ENCRYPTION_KEY` | 64-hex key or passphrase for AES-256-GCM secret encryption | Required in `NODE_ENV=production`; local fallback in dev/test |
| `MCP_STORE_PATH` | Path to persisted encrypted connector JSON file | `.satyaki/mcp-connectors.json` |
| `API_PUBLIC_URL` / `PORT` | Fallback OAuth callback base URL for background token refreshes (and HTTPS base for default CIMD metadata URL) | `http://localhost:4000/api/connectors/oauth/callback` |
| `MCP_OAUTH_CLIENT_METADATA_URL` | Optional explicit HTTPS Client ID Metadata Document (CIMD) URL for MCP servers supporting URL-based client IDs (e.g., Vercel MCP) | Derived from `API_PUBLIC_URL` when HTTPS |
| `MCP_ALLOW_PRIVATE_NETWORK` | Allow private/LAN IPs in HTTP MCP URLs (`"true"` to enable) | `"false"` (SSRF blocked) |
| `MCP_ALLOW_INSECURE_HTTP` | Allow non-loopback plain `http://` MCP URLs (`"true"` to enable) | `"false"` |
| `MCP_ALLOW_UNSAFE_STDIO` | Allow non-allowlisted stdio executables (`"true"` to enable) | `"false"` |

### Per-Integration Environment Variables
- **Slack (`slack`):** Optional `MCP_SLACK_OAUTH_CLIENT_ID`, `MCP_SLACK_OAUTH_CLIENT_SECRET` (pre-configures OAuth app credentials server-side; per-connector user/bot token `xoxp-`/`xoxb-` or per-connector OAuth credentials are stored encrypted per connection).
- **Notion (`notion`):** Optional `MCP_NOTION_OAUTH_CLIENT_ID`, `MCP_NOTION_OAUTH_CLIENT_SECRET`; stdio preset uses per-connector secret env `NOTION_TOKEN` (`ntn_...`).
- **Linear (`linear`):** Optional `MCP_LINEAR_OAUTH_CLIENT_ID`, `MCP_LINEAR_OAUTH_CLIENT_SECRET`; Bearer preset uses per-connector `lin_api_...` token.
- **Firecrawl (`firecrawl`):**
  - **Hosted Keyless:** No env vars or API key required (`https://mcp.firecrawl.dev/v2/mcp`).
  - **Hosted OAuth:** Optional `MCP_FIRECRAWL_OAUTH_CLIENT_ID`, `MCP_FIRECRAWL_OAUTH_CLIENT_SECRET` (`https://mcp.firecrawl.dev/v2/mcp-oauth`).
  - **Hosted Bearer / Stdio:** Per-connector Bearer key or stdio env `FIRECRAWL_API_KEY` (`fc-...`).
- **Himalayas (`himalayas`):**
  - **Public (Streamable HTTP):** No env vars or API key required (`https://mcp.himalayas.app/mcp`).
  - **OAuth 2.1 (PKCE S256):** Optional `MCP_HIMALAYAS_OAUTH_CLIENT_ID`, `MCP_HIMALAYAS_OAUTH_CLIENT_SECRET` (Dynamic Client Registration is supported at `https://mcp.himalayas.app/oauth/register`).
- **Ashby (`ashby`):**
  - **OAuth 2.1 (PKCE S256):** Optional `MCP_ASHBY_OAUTH_CLIENT_ID`, `MCP_ASHBY_OAUTH_CLIENT_SECRET` (`https://mcp.ashbyhq.com/mcp/v1`; Dynamic Client Registration is supported at `https://mcp-auth.ashbyhq.com/oidc/reg`). An Ashby Organization Admin must enable **MCP Server** under **Admin > Organization Setup > Opt-In Features**.
- **Vercel (`vercel`):**
  - **OAuth 2.1 (PKCE S256 + CIMD / DCR):** Uses `https://mcp.vercel.com` (project-specific `mcp.vercel.com/<team>/<project>` URLs are deprecated). Automatically advertises `clientMetadataUrl` (CIMD) when `MCP_OAUTH_CLIENT_METADATA_URL` or an HTTPS `API_PUBLIC_URL` is configured (served at `/api/connectors/oauth/client-metadata.json`), or accepts optional `MCP_VERCEL_OAUTH_CLIENT_ID` / `MCP_VERCEL_OAUTH_CLIENT_SECRET` for an approved Vercel OAuth app.
- **PostgreSQL (`postgres`):** Per-connector secret env `DATABASE_URI` (`postgresql://...`).
- **MongoDB (`mongodb`):** Per-connector secret env `MDB_MCP_CONNECTION_STRING` (`mongodb+srv://...` or `mongodb://...`).
- **GitHub (`github`):** Optional `MCP_GITHUB_OAUTH_CLIENT_ID`, `MCP_GITHUB_OAUTH_CLIENT_SECRET`; PAT preset uses per-connector `github_pat_...` / `ghp_...`.
- **Figma (`figma`):** Optional `MCP_FIGMA_OAUTH_CLIENT_ID`, `MCP_FIGMA_OAUTH_CLIENT_SECRET`; token preset uses per-connector `figd_...`.
- **Custom (`custom`):** Optional `MCP_CUSTOM_OAUTH_CLIENT_ID`, `MCP_CUSTOM_OAUTH_CLIENT_SECRET` plus user-supplied headers, Bearer tokens, or stdio env vars.

## Concurrency and storage

`buildAiSdkMcpTools` prepares up to four connectors concurrently. Set
`maxConcurrentConnections` to a positive integer to tune this per toolkit build.
Failures remain isolated per connector; queued setup observes cancellation before
starting. SDK calls share timeout cleanup in `core/http.ts`. Connections to the
same connector share an in-flight promise, and refresh reads credentials again
inside the connection epoch guard.

File storage uses asynchronous reads and atomic, serialized writes. It is intended
for a single process; large or multi-process deployments should supply a
`McpConnectionStore` implementation backed by their database. JSON serialization
and credential encryption still run synchronously on bounded application data.
