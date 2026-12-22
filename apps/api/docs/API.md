# Satyaki API Documentation

Base URL (local default): `http://localhost:4000`
API Prefix: `/api`
Runtime: **Bun + ElysiaJS** (with full Eden Treaty type export `type App` from `@satyaki/api`)

---

## 1. High-Level Architecture

```mermaid
flowchart TD
    Client["Web Client (apps/web + Eden Treaty)"]
    CORS["CORS Plugin (@elysiajs/cors)"]
    Obs["Observability Plugin (X-Request-Id + Centralized onError)"]
    Auth["Auth Plugins (plugin:auth / plugin:optional-auth + pdf-session.ts)"]

    Health["Health Module (/api/health)"]
    Events["Events Module (/api/events SSE Hub)"]
    Compare["Compare & Chat Module (/api/compare, /api/chat)"]
    Connectors["Connectors Module (/api/connectors/*)"]
    DocPdf["Document PDF Module (/api/artifacts/pdf/*)"]
    Images["Images Module (/api/images/*)"]

    AI["@satyaki/ai (OpenRouter, Firecrawl, Cloudflare FLUX)"]
    MCP["@satyaki/mcp (Connector Pool, OAuth 2.1 + CIMD/DCR, Encrypted Store)"]
    DB["@satyaki/db (SQLite Repositories + Local/S3 Storage)"]
    S3["Bun.S3Client / Local FS (Bun.file + Bun.write)"]

    Client --> CORS --> Obs
    Obs --> Health
    Obs --> Events
    Obs --> Connectors
    Obs --> Auth

    Auth --> Compare
    Auth --> DocPdf
    Auth --> Images

    Compare --> AI
    Compare --> MCP
    Compare --> DocPdf
    Connectors --> MCP
    DocPdf --> DB
    Images --> AI
    Images --> DB
    Images --> S3
```

---

## 2. Authentication & Session Isolation (`pdf-session.ts`)

File: `apps/api/src/common/auth/pdf-session.ts`
Wired via Elysia plugins in `apps/api/src/plugins/auth.ts`:
- **`createAuthPlugin`** (`{ requireAuth: true }` macro): enforces authentication and injects a guaranteed non-null `principal: { ownerId, isDevSession }`. Used by `/api/artifacts/pdf/*` and protected `/api/images/*` routes.
- **`createOptionalAuthPlugin`** (`derive`): resolves `principal: PdfPrincipal | null` without blocking unauthenticated requests. Used by `/api/compare` and `/api/chat` (only needed when reading private uploaded `attachmentIds`).

### Why `pdf-session.ts` Exists
Despite its legacy filename (`pdf-session.ts`), it is the **shared server-side user isolation & session verification layer** for all private user-owned resources (PDF documents, uploaded CSV/JSON/PDF attachments, and generated images). It guarantees that `ownerId` is **never trusted from request bodies or query strings**—it is derived strictly from a cryptographically signed token or an isolated non-production dev session.

### Token Format & Signing
- **Format:** `<ownerId>.<signature>`
- **`ownerId` regex:** `/^[a-zA-Z0-9._:@-]{2,128}$/`
- **Signature:** HMAC-SHA256 via `new Bun.CryptoHasher("sha256", secret).update(ownerId).digest("base64url")`
- **Verification:** Constant-time comparison via `timingSafeEqual`
- **Secret env var:** `PDF_SESSION_SECRET` (must be at least 16 characters; can also be injected via `createApp({ sessionSecret })` in tests)

### Principal Resolution Flow

```mermaid
flowchart TD
    Req["Incoming Request"] --> HasSecret{"PDF_SESSION_SECRET configured (>= 16 chars)?"}
    HasSecret -- Yes --> HasBearer{"Authorization: Bearer token present?"}
    HasBearer -- Yes --> VerifyBearer{"Valid HMAC-SHA256?"}
    VerifyBearer -- Yes --> AuthOk["Return { ownerId, isDevSession: false }"]
    VerifyBearer -- No --> AuthFail["Return null (401 on protected routes)"]

    HasBearer -- No --> HasCookie{"Cookie satyaki_session present?"}
    HasCookie -- Yes --> VerifyCookie{"Valid HMAC-SHA256?"}
    VerifyCookie -- Yes --> AuthOk
    VerifyCookie -- No --> AuthFail

    HasCookie -- No --> DevCheck{"NODE_ENV !== production AND PDF_DEV_SESSION_ENABLED !== false?"}
    HasSecret -- No --> DevCheck
    DevCheck -- No --> AuthFail
    DevCheck -- Yes --> HasDevCookie{"Valid satyaki_dev_sid cookie?"}
    HasDevCookie -- Yes --> DevCookieUser["Return { ownerId: dev:<cookie>, isDevSession: true }"]
    HasDevCookie -- No --> DefaultDev["Return { ownerId: dev:<PDF_DEV_USER_ID || dev-local>, isDevSession: true }"]
```

---

## 3. Core Request Flows

### 3.1 Chat / Compare Streaming Flow (`POST /api/compare` & `POST /api/chat`)

```mermaid
sequenceDiagram
    participant C as Client
    participant R as Compare Route
    participant A as Attachments
    participant G as Web Grounding (@satyaki/ai)
    participant M as MCP Toolkit (@satyaki/mcp)
    participant L as LLM (@satyaki/ai)

    C->>R: POST /api/compare (prompt, model, webSearch, enabledConnectors, attachmentIds)
    Note over R: Resolve optional principal + X-Request-Id
    opt attachmentIds provided and ownerId present
        R->>A: Fetch & authorize attachment metadata + inline CSV/JSON bytes (<= 64 KB)
        A-->>R: Untrusted attachment context block
    end
    opt webSearch / researchPaper / developerSearch / URL scrape
        R->>G: Plan queries & execute search/scrape
        G-->>C: SSE search_status (preparing -> searching)
        G-->>C: SSE search_results + search_status (done/empty)
    end
    opt enabledConnectors provided
        R->>M: Connect up to 4 MCP servers concurrently & rank top 16 tools
    end
    R->>L: Stream model response (up to 10 MCP tool steps)
    loop Tool calls & text chunks
        M-->>C: SSE mcp_tool_call (calling -> done/error)
        L-->>C: SSE model_delta
    end
    L-->>C: SSE model_done (ttftMs, totalMs, usage)
    R-->>C: SSE done ({})
```

### 3.2 MCP OAuth 2.1 + PKCE S256 + CIMD / DCR Flow

```mermaid
sequenceDiagram
    participant C as Client Browser
    participant API as /api/connectors
    participant MCP as McpConnectorManager
    participant AS as Remote OAuth Server (e.g. Vercel / Ashby)

    C->>API: POST /api/connectors ({ providerId, presetId })
    API-->>C: 201 { connector (status: requires_auth) }
    C->>API: POST /api/connectors/:id/oauth/start ({ callbackOrigin })
    API->>MCP: beginOAuthAuthorization (PKCE S256 + CIMD or DCR)
    MCP->>AS: Discover RFC 9728 PRM + OAuth AS metadata
    alt Server supports CIMD & HTTPS clientMetadataUrl configured
        Note over MCP,AS: Uses client_id = https://.../api/connectors/oauth/client-metadata.json
    else Fallback to Dynamic Client Registration
        MCP->>AS: POST registration_endpoint (token_endpoint_auth_method: none)
    end
    API-->>C: 200 { status: "redirect", authorizationUrl, state, callbackOrigin }
    C->>AS: User authorizes in popup window
    AS->>API: GET /api/connectors/oauth/callback?code=...&state=...
    API->>MCP: Exchange code + PKCE verifier -> encrypt & persist tokens -> discover tools
    API-->>C: 200 HTML popup (postMessage satyaki-mcp-oauth + auto-close)
```

### 3.3 Image Generation SSE Flow (`POST /api/images/generate`)

```mermaid
sequenceDiagram
    participant C as Client
    participant R as Images Route (requireAuth)
    participant S as Images Service (O(1) Semaphore)
    participant AI as @satyaki/ai (Refine + Cloudflare FLUX)
    participant ST as Storage (Bun.S3Client / Bun.write)
    participant DB as SQLite / Memory Catalog

    C->>R: POST /api/images/generate (prompt, steps, aspectRatio, seed)
    R->>S: Acquire concurrency slot (max 4 active, max 64 queued)
    S-->>C: SSE { stage: "refining", id }
    S->>AI: refineImagePrompt(prompt, aspectRatio)
    S-->>C: SSE { stage: "generating", id, refinedPrompt }
    S->>AI: generateImageWithCloudflare(refinedPrompt, steps, seed)
    S-->>C: SSE { stage: "uploading", id }
    S->>ST: Write image bytes (generations/<id>.<ext>)
    S->>DB: Upsert GeneratedImageRecord (rolls back object on failure)
    S-->>C: SSE { stage: "complete", id, imageUrl, key, ... }
```

---

## 4. Common Conventions, Headers & Error Envelopes

### Standard Headers
- **Request headers allowed by CORS:** `Content-Type`, `Authorization`, `Idempotency-Key`, `Range`, `X-Request-Id`
- **Response headers exposed by CORS:** `Content-Range`, `Accept-Ranges`, `Content-Disposition`, `ETag`, `X-Request-Id`
- **Correlation ID (`X-Request-Id`):** Every response includes `X-Request-Id` (echoed if caller sends a safe `/^[a-zA-Z0-9._-]{1,128}$/` value; otherwise auto-generated UUID v4).

### Standard Error Envelope
Returned by the global `plugin:observability` `onError` handler across all JSON endpoints:

```json
{
  "errorCode": "NOT_FOUND",
  "error": "Generated image not found.",
  "requestId": "c8d7a640-7f0d-4f6f-9c83-0e8b9d501b12"
}
```

| HTTP Status | Typical `errorCode` | Meaning |
| --- | --- | --- |
| `400` | `MALFORMED_REQUEST`, `BAD_REQUEST`, `UNSUPPORTED_FILE_TYPE`, `INVALID_VERSION`, `CONNECTOR_CREATE_FAILED` | Invalid input, malformed JSON/multipart, or provider configuration failure |
| `401` | `FORBIDDEN` | Missing or invalid session credentials on a `requireAuth` endpoint |
| `403` | `FORBIDDEN` | Authenticated user does not own the requested resource |
| `404` | `NOT_FOUND` | Route, connector, document, revision, attachment, or image not found |
| `413` | `FILE_TOO_LARGE` | Uploaded PDF or CSV/JSON exceeds allowed byte limits |
| `416` | *(empty body + `Content-Range: bytes */<size>`)* | Invalid HTTP byte `Range` header on PDF streaming |
| `422` | `VALIDATION_ERROR` | TypeBox schema validation failed on `body`, `query`, or `params` |
| `500` | `INTERNAL_ERROR` | Unexpected server failure (details masked in `NODE_ENV=production`) |
| `502` | `CONNECTOR_REFRESH_FAILED` | Upstream MCP server connection/refresh failed (includes `connector` snapshot) |
| `503` | `SSE_CAPACITY_EXCEEDED`, `IMAGE_QUEUE_FULL` | Bounded capacity limit reached |

---

## 5. Endpoint Reference

### 5.1 Health

#### `GET /api/health`
- **Auth:** Public
- **Response `200 OK`:**
```json
{ "status": "ok" }
```

---

### 5.2 Shared Server-Sent Events

#### `GET /api/events`
- **Auth:** Public
- **Behavior:** Opens a persistent SSE stream (`text/event-stream`) subscribed to `eventHub`. Immediately emits `: connected\n\n`. Automatically unsubscribes on client abort (`request.signal`) or stream cancel. Enforces `maxSubscribers` (default `1000`, `503` when full).
- **Stream Frame Format:**
```text
: connected

id: run-1
event: run.started
data: {"runId":"run-1"}
```

---

### 5.3 Compare & Chat Streaming

#### `POST /api/compare` and `POST /api/chat`
Both routes invoke the exact same streaming chat/compare pipeline.
- **Auth:** Optional (`plugin:optional-auth`; required only if resolving user-owned `attachmentIds`)
- **Headers:** `Content-Type: application/json`, optional `Idempotency-Key` (used as fallback `requestId`)
- **Request Body (`CompareBodySchema`):**
```json
{
  "prompt": "Check the latest deployment status for my project",
  "userPrompt": "Optional raw user prompt before client preprocessing",
  "chatId": "chat_123",
  "requestId": "req_123",
  "attachmentIds": ["att_0123456789abcdef0123"],
  "model": "google/gemini-2.5-flash-lite",
  "webSearch": false,
  "searchQuery": "optional override query",
  "searchMode": "fast",
  "researchPaper": false,
  "researchQuery": "optional research query (<= 400 chars)",
  "developerSearch": false,
  "developerQuery": "optional developer docs query (<= 400 chars)",
  "enabledConnectors": ["mcp_1234567890abcdef"]
}
```
- **Validation constraints:**
  - `prompt`: required string (`minLength: 1`)
  - `attachmentIds`: optional array (max 8 items, each 1–128 chars)
  - `searchMode`: `"turbo" | "fast" | "basic" | "advanced"`
  - `enabledConnectors`: optional array (max 16 connector IDs)
- **Response `200 OK` (`text/event-stream`):**
  Emits SSE events:
  - `event: search_status` → `{ status: "preparing"|"searching"|"done"|"empty"|"error", queries: string[], provider?: string, mode?: WebSearchMode, error?: string }`
  - `event: search_results` → `{ queries, sources, papers?, developerResults?, truncated, partial?, answer?, provider?, mode? }`
  - `event: mcp_tool_call` → `{ modelId, callId, connectorId, connectorName, providerId, toolName, publicToolName, status: "calling"|"done"|"error", args?, resultPreview?, error?, durationMs? }`
  - `event: model_delta` → `{ modelId: string, delta: string }`
  - `event: model_done` → `{ modelId: string, ttftMs: number, totalMs: number, usage: { inputTokens: number, outputTokens: number } }`
  - `event: model_error` → `{ modelId: string, error: string }`
  - `event: done` → `{}`

---

### 5.4 MCP Connectors (`/api/connectors`)

Supported `providerId` values:
`"database" | "notion" | "linear" | "slack" | "figma" | "github" | "firecrawl" | "himalayas" | "ashby" | "vercel" | "custom"`

#### `GET /api/connectors/catalog`
- **Auth:** Public
- **Response `200 OK`:**
```json
{
  "catalog": [
    {
      "providerId": "vercel",
      "name": "Vercel",
      "description": "Search Vercel docs, manage teams, projects, and deployments...",
      "category": "engineering",
      "defaultTransport": "http",
      "defaultUrl": "https://mcp.vercel.com",
      "supportedAuthModes": ["oauth"],
      "docsUrl": "https://vercel.com/docs/agent-resources/vercel-mcp",
      "presets": [
        {
          "id": "vercel-oauth",
          "label": "Vercel MCP (OAuth)",
          "description": "...",
          "transport": "http",
          "authMode": "oauth",
          "url": "https://mcp.vercel.com",
          "defaultOAuthScopes": ["openid", "offline_access"],
          "oauthSetupHelp": "..."
        }
      ]
    }
  ],
  "oauthCallbackUrl": "http://localhost:4000/api/connectors/oauth/callback",
  "preconfiguredOAuthProviders": []
}
```

#### `GET /api/connectors`
- **Auth:** Public
- **Response `200 OK`:** `{ "connectors": McpConnectionPublic[] }` (secrets are always stripped; only `hasCredentials`, `envKeys`, and `headerKeys` are returned).

#### `POST /api/connectors`
- **Auth:** Public
- **Request Body (`CreateConnectorBodySchema`):**
```json
{
  "providerId": "vercel",
  "presetId": "vercel-oauth",
  "name": "My Vercel",
  "transport": "http",
  "authMode": "oauth",
  "url": "https://mcp.vercel.com",
  "command": "npx",
  "args": ["-y", "@notionhq/notion-mcp-server"],
  "bearerToken": "optional secret",
  "oauthClientId": "optional static client id",
  "oauthClientSecret": "optional static client secret",
  "oauthScopes": "openid offline_access",
  "headers": { "X-Custom": "value" },
  "env": { "NOTION_TOKEN": "ntn_..." },
  "enabled": true,
  "testOnCreate": true
}
```
- **Behavior:** For non-OAuth connectors when `testOnCreate !== false`, automatically connects and discovers tools. OAuth connectors start in `status: "requires_auth"`.
- **Response `201 Created`:** `{ "connector": McpConnectionPublic }`
- **Errors:** `400` (`CONNECTOR_CREATE_FAILED`), `422` (`VALIDATION_ERROR`).

#### `PATCH /api/connectors/:id`
- **Auth:** Public
- **Params:** `id` (string, `minLength: 1`)
- **Request Body (`UpdateConnectorBodySchema`):** Any subset of `name`, `enabled`, `url`, `command`, `args`, `authMode`, `bearerToken`, `oauthClientId`, `oauthClientSecret`, `oauthScopes`, `headers`, `env`.
- **Response `200 OK`:** `{ "connector": McpConnectionPublic }`
- **Errors:** `400` (`CONNECTOR_UPDATE_FAILED`), `404` (`NOT_FOUND`).

#### `POST /api/connectors/:id/refresh`
- **Auth:** Public
- **Params:** `id`
- **Behavior:** Reconnects to the MCP server and refreshes its discovered tools list.
- **Response `200 OK`:** `{ "connector": McpConnectionPublic }`
- **Errors:** `404` (`NOT_FOUND`), `502` (`CONNECTOR_REFRESH_FAILED`, response includes `{ errorCode, error, connector, requestId }`).

#### `POST /api/connectors/:id/oauth/start`
- **Auth:** Public
- **Params:** `id`
- **Request Body (optional):** `{ "callbackOrigin": "https://api.example.com" }`
- **Response `200 OK`:**
  - Either `{ "status": "authorized" }`
  - Or `{ "status": "redirect", "authorizationUrl": "https://...", "state": "...", "callbackOrigin": "https://..." }`
- **Errors:** `400` (`OAUTH_START_FAILED`), `404` (`NOT_FOUND`).

#### `GET /api/connectors/oauth/client-metadata.json`
- **Auth:** Public (`Cache-Control: public, max-age=3600`)
- **Purpose:** Serves the RFC / MCP Client ID Metadata Document (CIMD) used by CIMD-enabled servers such as Vercel MCP.
- **Response `200 OK`:**
```json
{
  "client_id": "https://api.example.com/api/connectors/oauth/client-metadata.json",
  "client_name": "Satyaki AI",
  "client_uri": "https://api.example.com",
  "redirect_uris": ["https://api.example.com/api/connectors/oauth/callback"],
  "grant_types": ["authorization_code", "refresh_token"],
  "response_types": ["code"],
  "token_endpoint_auth_method": "none"
}
```

#### `GET /api/connectors/oauth/callback`
- **Auth:** Public (browser redirect target from OAuth authorization server)
- **Query (`OAuthCallbackQuerySchema`):** `code?`, `state?`, `error?`, `error_description?`
- **Response `200 OK` / `400 Bad Request` (`text/html; charset=utf-8`):** Self-closing HTML popup that posts `{ type: "satyaki-mcp-oauth", ok, connectorId?, error? }` to `window.opener`.

#### `DELETE /api/connectors/:id`
- **Auth:** Public
- **Params:** `id`
- **Response `200 OK`:** `{ "deleted": true }`
- **Errors:** `404` (`NOT_FOUND`).

---

### 5.5 Document PDF & Attachments (`/api/artifacts/pdf`)

All endpoints require authentication (`requireAuth: true`) and enforce strict `ownerId` isolation.

#### `POST /api/artifacts/pdf/upload`
- **Auth:** Required (`401` if unauthenticated)
- **Request Body (`multipart/form-data`):**
  - `file` (required `File`): `.pdf` (validated via `%PDF-` magic bytes, max `PDF_LIMITS.maxUploadBytes`), `.csv`, or `.json` (validated off-thread in `validate-data-worker.ts`, max `5 MB`)
  - `chatId` (optional string matching `/^[a-zA-Z0-9._-]{1,128}$/`)
- **Response `201 Created`:**
```json
{
  "ok": true,
  "attachmentId": "att_a1b2c3d4e5f60718293a",
  "filename": "metrics.csv",
  "mimeType": "text/csv",
  "kind": "csv",
  "byteLength": 128,
  "storageKey": "attachments/att_a1b2c3d4e5f60718293a.csv"
}
```
- **Errors:** `400` (`MALFORMED_REQUEST`, `INVALID_CHAT_ID`, `MISSING_FILE`, `EMPTY_FILE`, `UNSUPPORTED_FILE_TYPE`, `MALFORMED_PDF`, `INVALID_CSV`, `INVALID_JSON`), `401`, `413` (`FILE_TOO_LARGE`).

#### `GET /api/artifacts/pdf/:documentId`
- **Auth:** Required
- **Params:** `documentId` (1–128 chars)
- **Query:** `chatId?`, `beforeVersion?`, `limit?`
- **Response `200 OK` (`Cache-Control: private, no-store`):**
```json
{
  "document": {
    "id": "doc_1",
    "conversationId": "chat_1",
    "userId": "user_alice",
    "title": "Architecture Report",
    "templateId": "executive-report",
    "status": "ready",
    "currentVersion": 1,
    "createdAt": "...",
    "updatedAt": "..."
  },
  "revisions": [
    {
      "id": "rev_1",
      "documentId": "doc_1",
      "version": 1,
      "pdfStoragePath": "documents/doc_1/v1.pdf",
      "promptSummary": "Initial v1",
      "compileWarnings": [],
      "createdAt": "..."
    }
  ],
  "versions": [
    {
      "version": 1,
      "promptSummary": "Initial v1",
      "templateId": "executive-report",
      "status": "ready",
      "createdAt": "..."
    }
  ]
}
```
- **Errors:** `400` (`INVALID_DOCUMENT_ID`), `401`, `404` (`NOT_FOUND`).

#### `GET /api/artifacts/pdf/:documentId/versions/:version/file`
- **Auth:** Required
- **Params:** `documentId`, `version` (positive integer string)
- **Query:** `download?` (`"1"` or `"true"` sets `Content-Disposition: attachment`; otherwise `inline`), `chatId?`
- **Headers:** optional `Range: bytes=<start>-<end>`
- **Response `200 OK` or `206 Partial Content` (`application/pdf`):** Streams bytes on demand in 256 KB chunks via `ReadableStream` (`Accept-Ranges: bytes`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`).
- **Errors:** `400` (`INVALID_VERSION`), `401`, `404` (`NOT_FOUND`), `416` (invalid `Range`).

#### `GET /api/artifacts/pdf/:documentId/versions/:version/source`
- **Auth:** Required
- **Params:** `documentId`, `version`
- **Query:** `chatId?`, `download?`
- **Response `200 OK` (`text/plain; charset=utf-8`):** Raw LaTeX `.tex` source string with `Content-Disposition: inline; filename="<title>-v<version>.tex"`.
- **Errors:** `400`, `401`, `404`.

---

### 5.6 Images (`/api/images`)

#### `POST /api/images/generate`
- **Auth:** Required
- **Request Body (`GenerateImageBodySchema`):**
```json
{
  "prompt": "Botanical glass atrium at sunrise",
  "steps": 4,
  "aspectRatio": "16:9",
  "seed": 42,
  "sourceImageName": "optional reference label (<= 200 chars)"
}
```
  - `prompt`: required string (1–2000 chars)
  - `steps`: optional integer (`1`–`8`, default `4`)
  - `aspectRatio`: optional `"1:1" | "16:9" | "9:16" | "4:3" | "3:4"` (default `"1:1"`)
  - `seed`: optional integer (`0`–`2147483647`)
- **Response `200 OK` (`text/event-stream`):**
  Emits `data:` SSE JSON frames of type `ImageStreamEvent`:
  1. `{ "stage": "refining", "id": "<uuid>" }`
  2. `{ "stage": "generating", "id": "<uuid>", "refinedPrompt": "..." }`
  3. `{ "stage": "uploading", "id": "<uuid>" }`
  4. `{ "stage": "complete", "id": "<uuid>", "imageUrl": "...", "key": "generations/<uuid>.jpg", "originalPrompt": "...", "refinedPrompt": "...", "aspectRatio": "16:9", "steps": 4, "seed": 42, "contentType": "image/jpeg", "createdAt": 1734800000000 }`
  - On failure: `{ "stage": "error", "id": "<uuid>", "message": "<sanitized error>" }`
- **Errors:** `401`, `422` (`VALIDATION_ERROR`).

#### `GET /api/images`
- **Auth:** Required
- **Query (`ImageListQuerySchema`):** `limit?` (`1`–`100`, default `40`), `offset?` (`0`–`10000`, default `0`)
- **Response `200 OK`:**
```json
{
  "items": [
    {
      "id": "...",
      "key": "generations/....png",
      "imageUrl": "...",
      "originalPrompt": "...",
      "refinedPrompt": "...",
      "aspectRatio": "16:9",
      "steps": 6,
      "seed": 7,
      "contentType": "image/png",
      "createdAt": 1734800000000
    }
  ],
  "total": 1,
  "limit": 40,
  "offset": 0
}
```

#### `GET /api/images/templates`
- **Auth:** Public (`Cache-Control: public, max-age=300, stale-while-revalidate=3600`)
- **Query (`ImageTemplatesQuerySchema`):** `category?` (`"featured" | "restyle" | "design" | "visualize" | "creators"`)
- **Response `200 OK`:** `{ "categories": [...], "defaultPalette": {...}, "items": ImageInspirationCard[], "total": number }` (rewrites asset URLs when `IMAGE_TEMPLATES_CDN_URL` is configured).

#### `GET /api/images/:id`
- **Auth:** Required (strictly scoped to caller's `ownerId`)
- **Params:** `id` (1–100 chars)
- **Response `200 OK`:** `GeneratedImageRecord`
- **Errors:** `401`, `404`.

#### `GET /api/images/:id/file`
- **Auth:** Required
- **Params:** `id`
- **Response `200 OK`:** Raw binary image (`image/jpeg`, `image/png`, or `image/webp`) with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
- **Errors:** `401`, `404`.

#### `GET /api/images/:id/download`
- **Auth:** Required
- **Params:** `id`
- **Response `200 OK`:** Same binary image with `Content-Disposition: attachment; filename="satyaki-<prompt-slug>.<ext>"`.
- **Errors:** `401`, `404`.

#### `DELETE /api/images/:id`
- **Auth:** Required
- **Params:** `id`
- **Behavior:** Removes the catalog record first (owner-scoped), then best-effort deletes the backing object from S3 or local storage.
- **Response `200 OK`:** `{ "deleted": true, "id": "<id>" }`
- **Errors:** `401`, `404`.
