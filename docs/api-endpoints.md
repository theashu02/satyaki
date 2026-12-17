# API Endpoint Reference

## Inventory

The API currently registers **18 HTTP endpoints** in `apps/api`. The server mounts them under `/api`; the web client uses `NEXT_PUBLIC_API_URL` as its base URL, defaulting to `http://localhost:4000`.

| # | Method | Path | Purpose |||||||
|---:|---|---|---|
| 1 | GET | `/api/health` | Return API health status. |
| 2 | GET | `/api/events` | Open a server-sent event stream. |
| 3 | POST | `/api/compare/` | Stream a model response with optional web search, MCP tools, and PDF tools. |
| 4 | POST | `/api/chat/` | Stream a chat response using the same handler as `/compare/`. |
| 5 | GET | `/api/connectors/catalog` | Return supported MCP providers and OAuth callback information. |
| 6 | GET | `/api/connectors/` | List configured MCP connectors. |
| 7 | POST | `/api/connectors/` | Create and optionally test an MCP connector. |
| 8 | PATCH | `/api/connectors/:id` | Update an MCP connector. |
| 9 | POST | `/api/connectors/:id/refresh` | Test or refresh an MCP connector connection and tools. |
| 10 | POST | `/api/connectors/:id/oauth/start` | Begin OAuth authorization for a connector. |
| 11 | GET | `/api/connectors/oauth/callback` | Complete the OAuth redirect and return a popup page. |
| 12 | DELETE | `/api/connectors/:id` | Delete an MCP connector. |
| 13 | POST | `/api/images/generate` | Stream image generation progress and result. |
| 14 | POST | `/api/artifacts/upload` | Upload a PDF and enqueue inspection. |
| 15 | GET | `/api/pdf-jobs/:jobId` | Read a PDF job's status. |
| 16 | GET | `/api/artifacts` | List PDF artifacts for a chat. |
| 17 | GET | `/api/artifacts/:id` | Read PDF artifact metadata and a page of versions. |
| 18 | GET | `/api/artifacts/:id/versions/:version/file` | Read or download a PDF version, with byte-range support. |

The route inventory comes from `apps/api/src/app.ts` and the feature route modules. The count is application-defined method/path registrations; CORS middleware `OPTIONS` handling is not counted as a feature endpoint. The PDF worker has no HTTP server route registration in the inspected source. Test-only servers are not counted. `/ready` is not registered in the current API code.

PDF creation and editing are invoked through the `/api/chat/` or `/api/compare/` stream when PDF context/tool conditions are met; the HTTP routes separately provide upload, job status, metadata, listing, and file access. The shared types package also declares image-edit request/response contracts, but no image-edit HTTP route is registered in the API.

### Server and CORS

The server listens on `PORT` (default `4000`) and mounts routes under `/api`. CORS credentials are enabled. Allowed methods are `GET`, `POST`, `PATCH`, `DELETE`, and `OPTIONS`; allowed headers are `Content-Type`, `Authorization`, `Idempotency-Key`, and `Range`. `Content-Range`, `Accept-Ranges`, `Content-Disposition`, and `ETag` are exposed to browser clients. `CORS_ORIGIN` accepts a comma-separated origin list; the code defaults to `http://localhost:3000` and `http://127.0.0.1:3000`.

## Shared behavior and types

### Authentication

The connector, image, health, event, chat, and compare route handlers do not enforce user authentication. Connector OAuth is provider authorization, not authentication for these API routes. A deployment gateway could add authentication outside this code; that is **Needs verification**.

PDF routes call `resolvePdfPrincipal`:

- With `PDF_SESSION_SECRET` configured to a trimmed value of at least 16 characters, the handler accepts a signed `Authorization: Bearer <token>` or `satyaki_session=<token>` cookie. The token is `ownerId.signature`, with an HMAC-SHA256 signature encoded as base64url.
- If a Bearer header is present but invalid, the request is rejected. If a `satyaki_session` cookie is present but invalid, the request is rejected.
- In non-production, the resolver can use a `satyaki_dev_sid` cookie or a default development identity (`PDF_DEV_USER_ID`, falling back to `dev-local`). This fallback is disabled in production and can be disabled elsewhere with `PDF_DEV_SESSION_ENABLED=false`.
- Protected PDF routes return `401` when no principal can be resolved. No login/session-issuance endpoint was found in the API; how production credentials are created is **Needs verification**.

The `/chat/` and `/compare/` handlers attempt to resolve the same principal, but do not reject an unresolved principal. PDF tools need an owner and chat ID; ordinary model streaming can proceed without them.

### Validation and error responses

Routes with Elysia `t` schemas validate their declared body, path, or query fields. An invalid image body is verified to return `422`; the exact framework-generated validation response shape is not defined by these handlers (**Needs verification**). Route-specific statuses and response bodies are listed below. Uncaught storage, repository, or framework errors have no route-specific response contract (**Needs verification**).

### Chat and compare request body

Both streaming endpoints use `CompareBodySchema`:

| Field | Type | Required | Constraints / behavior |
|---|---|---:|---|
| `prompt` | string | Yes | At least 1 character. |
| `chatId` | string | No | 1–128 characters. Used to scope PDF tools. |
| `requestId` | string | No | 1–128 characters. If omitted, `Idempotency-Key` can supply it; otherwise the service generates one. |
| `activeArtifactId` | string | No | 1–128 characters. |
| `selectedVersion` | integer | No | 1–100000. |
| `pdfMode` | boolean | No | Requests PDF tool availability when context is available. |
| `model` | string | No | At least 1 character. |
| `webSearch` | boolean | No | Enables search when true. |
| `searchQuery` | string | No | Search input; falls back to `prompt`. |
| `searchMode` | `turbo \| fast \| basic \| advanced` | No | Defaults to the configured parallel-search mode. |
| `enabledConnectors` | string[] | No | Each item has at least 1 character; maximum 16. |

`Authorization` and the session cookies described above are optional for these two routes. `Idempotency-Key` is an optional header; it is used only when `requestId` is absent.

The response is a `text/event-stream`. Events use the `CompareEvent` union from `packages/types`:

- `search_status`: `{ status, queries, provider?, mode?, error? }`
- `search_results`: `{ queries, sources, truncated, answer?, provider?, mode? }`
- `mcp_tool_call`: `{ modelId, callId, connectorId, connectorName, providerId, toolName, publicToolName, status, args?, resultPreview?, error?, durationMs? }`
- `pdf_stage`: `{ jobId, operation, stage, artifactId?, version?, title?, mode?, pageCount?, unchanged?, errorCode?, errorMessage? }`; operation/state/mode/error code use the PDF contract enums.
- `model_delta`: `{ modelId, delta }`
- `model_done`: `{ modelId, ttftMs, totalMs, usage: { inputTokens, outputTokens } }`
- `model_error`: `{ modelId, error }`
- `done`: `{}`

Search/model failures are generally emitted as stream events followed by `done`; they are not converted to an HTTP error by these handlers. `MOCK_STREAM=true` selects the mock candidate executor.

### MCP connector types

The public connector response is `McpConnectionPublic`: `id`, `providerId`, `name`, `slug`, `transport`, `authMode`, `hasCredentials`, `enabled`, `status`, `tools`, `toolCount`, `createdAt`, and `updatedAt`, plus optional `presetId`, `url`, `command`, `args`, `envKeys`, `headerKeys`, `oauthScopes`, `lastError`, and `lastSyncedAt`. Each tool has `name` and `publicName`, with optional `title`, `description`, and `inputSchema`. Secret values are not part of this public response type.

## Endpoint details

### 1. `GET /api/health`

**Purpose and application use:** Lightweight health response. `apps/web/hooks/queries/health.ts` calls it through `getApiHealth` in `apps/web/lib/api.ts`.

**Authentication:** None in the route.

**Request:** No path parameters, query parameters, headers, or body are required.

**Response and status codes:** `200` JSON `{ "status": "ok" }`. No route-specific error response is defined.

**Example:**

```http
GET /api/health
```

```json
{ "status": "ok" }
```

### 2. `GET /api/events`

**Purpose and application use:** Opens an SSE connection backed by the in-process `SseHub`. The stream begins with the comment `: connected`; later published events are encoded as SSE `id`, `event`, and JSON `data` fields. No production web-client subscription or production event publisher was found in the inspected code; the active application use is **Needs verification**.

**Authentication:** None in the route.

**Request:** No path parameters, query parameters, headers, or body are required.

**Response and status codes:** `200 text/event-stream`, with `Cache-Control: no-cache, no-transform` and `Connection: keep-alive`. Event names containing line breaks, invalid IDs, or non-serializable data are rejected by the hub publisher; those are server-side publish errors, not request errors for this endpoint.

**Example:**

```http
GET /api/events
Accept: text/event-stream
```

```text
: connected

event: run.started
data: {"runId":"run-1"}

```

The `run.started` example is also used by the API route test; the route accepts events published to the hub and does not define a fixed event-name list.

### 3. `POST /api/compare/`

**Purpose and application use:** Streams a response through the same handler as `/api/chat/`. It supports the shared chat request body, optional web search, MCP tools, and PDF tools. Current web application calls found use `/api/chat/`; this route is exercised directly by API tests and other current production callers are **Needs verification**.

**Authentication:** Not required. If a valid PDF principal is available, its owner ID can scope PDF operations.

**Request:** No path or query parameters. JSON body is the shared **Chat and compare request body** above. Optional `Authorization`, cookies, and `Idempotency-Key` behave as described there.

**Response and status codes:** Normally `200 text/event-stream`. Stream events use the shared `CompareEvent` list above. Invalid body schema returns `422` (verified for the same schema on `/api/compare` in `app.test.ts`; exact validation body is **Needs verification**).

**Example:**

```http
POST /api/compare/
Content-Type: application/json
```

```json
{ "prompt": "Compare Bun and Node.js", "webSearch": false }
```

```text
event: model_delta
data: {"modelId":"<selected-model>","delta":"Here is the comparison..."}

event: model_done
data: {"modelId":"<selected-model>","ttftMs":120,"totalMs":900,"usage":{"inputTokens":20,"outputTokens":80}}

event: done
data: {}

```

Timing, token counts, model ID, and generated text vary at runtime; the values above illustrate the event shape.

### 4. `POST /api/chat/`

**Purpose and application use:** Main chat stream. `apps/web/hooks/queries/chat.ts` calls it through `postChatStream`. It invokes the same stream service and accepts the same optional search, connector, and PDF fields as `/api/compare/`.

**Authentication:** Not required. A resolved principal is used when PDF operations need owner scoping.

**Request:** No path or query parameters. JSON body is the shared **Chat and compare request body** above. `Idempotency-Key` is used as `requestId` only if the body omits `requestId`.

**Response and status codes:** Normally `200 text/event-stream` with the shared `CompareEvent` event types. Invalid body schema returns `422`; exact validation response body is **Needs verification**.

**Example:**

```http
POST /api/chat/
Content-Type: application/json
Idempotency-Key: chat-turn-42
```

```json
{ "prompt": "Summarize this topic", "webSearch": true, "searchMode": "fast" }
```

```text
event: search_status
data: {"status":"preparing","queries":[],"provider":"<provider>","mode":"fast"}

event: search_results
data: {"queries":["<query>"],"sources":[],"truncated":false,"provider":"<provider>","mode":"fast"}

event: done
data: {}

```

The stream can emit further `search_status`, `mcp_tool_call`, `pdf_stage`, `model_delta`, `model_done`, or `model_error` events as applicable.

### 5. `GET /api/connectors/catalog`

**Purpose and application use:** Returns the supported MCP connector catalog and OAuth callback URL. Used by connector query hooks in `apps/web/hooks/queries/connectors.ts`.

**Authentication:** None in the route.

**Request:** No path/query parameters or body. The callback URL can depend on `API_PUBLIC_URL`, request forwarding headers, or the request URL.

**Response and status codes:** `200` JSON `{ catalog, oauthCallbackUrl, preconfiguredOAuthProviders }`. Catalog items contain provider ID, name, description, category, default transport, optional default URL, supported auth modes, preset options, and optional docs URL. Presets contain ID, label, description, transport, auth mode, and may contain URL/command/args, environment-key descriptions, token help, or OAuth setup details. Runtime URL-construction errors are not handled by the route (**Needs verification**).

**Example:**

```http
GET /api/connectors/catalog
```

```json
{
  "catalog": [
    {
      "providerId": "github",
      "name": "GitHub (Official)",
      "description": "Search repositories, pull requests, issues, and code via Official GitHub MCP.",
      "category": "engineering",
      "defaultTransport": "http",
      "defaultUrl": "https://api.githubcopilot.com/mcp/",
      "supportedAuthModes": ["token", "oauth"],
      "presets": [
        { "id": "github-pat", "label": "GitHub Remote MCP (Personal Access Token)", "description": "Official GitHub remote MCP endpoint authenticated with a GitHub PAT.", "transport": "http", "authMode": "token", "url": "https://api.githubcopilot.com/mcp/", "tokenPlaceholder": "github_pat_... or ghp_...", "tokenHelp": "Create a fine-grained PAT in GitHub Settings -> Developer settings." },
        { "id": "github-oauth", "label": "GitHub Remote MCP (OAuth)", "description": "Official GitHub remote MCP endpoint with OAuth 2.1.", "transport": "http", "authMode": "oauth", "url": "https://api.githubcopilot.com/mcp/" }
      ],
      "docsUrl": "https://github.com/github/github-mcp-server"
    }
  ],
  "oauthCallbackUrl": "https://api.example.test/api/connectors/oauth/callback",
  "preconfiguredOAuthProviders": ["github"]
}
```

The `preconfiguredOAuthProviders` list depends on configured provider OAuth client credentials. The actual catalog is the `MCP_CONNECTOR_CATALOG` constant in `packages/mcp/src/catalog.ts`.

### 6. `GET /api/connectors/`

**Purpose and application use:** Lists configured connectors for the connector UI. Called by `getConnectorsList` from `apps/web/lib/api.ts` and the connectors query hooks.

**Authentication:** None in the route.

**Request:** No path/query parameters or body.

**Response and status codes:** `200` JSON `{ "connectors": McpConnectionPublic[] }`. No route-specific error status is defined for manager/storage failures; error response is **Needs verification**.

**Example:**

```http
GET /api/connectors
```

```json
{ "connectors": [{ "id": "mcp_123", "providerId": "github", "name": "GitHub", "slug": "github", "transport": "http", "authMode": "oauth", "hasCredentials": true, "enabled": true, "status": "connected", "tools": [], "toolCount": 0, "createdAt": "<ISO-8601>", "updatedAt": "<ISO-8601>" }] }
```

### 7. `POST /api/connectors/`

**Purpose and application use:** Creates a connector. The web app calls `createMcpConnector` from its connector mutation. For non-OAuth connectors, it tests the connection by default; test failure is retained in the connector record and still returns `201`.

**Authentication:** None in the route.

**Request:** No path/query parameters. JSON body fields:

| Field | Type | Required | Constraints |
|---|---|---:|---|
| `providerId` | `database \| notion \| linear \| slack \| figma \| github \| custom` | Yes | — |
| `presetId` | string | No | Minimum length 1. |
| `name` | string | No | 1–120 characters. |
| `transport` | `http \| stdio` | No | — |
| `authMode` | `oauth \| token \| headers \| stdio` | No | — |
| `url`, `command`, `bearerToken`, `oauthClientId`, `oauthClientSecret`, `oauthScopes` | string | No | No additional length constraints in this schema. |
| `args` | string[] | No | — |
| `headers`, `env` | string-to-string records | No | — |
| `enabled`, `testOnCreate` | boolean | No | Connector manager applies its own defaults when omitted. |

**Response and status codes:** `201` `{ connector: McpConnectionPublic }`; `400` `{ error: string }` for create errors, with MCP secrets scrubbed. Schema validation failure returns `422`; exact body is **Needs verification**. The optional connection test does not change the `201` status if it fails.

**Example:**

```http
POST /api/connectors
Content-Type: application/json
```

```json
{ "providerId": "github", "authMode": "token", "bearerToken": "<token>", "name": "Work GitHub" }
```

```json
{ "connector": { "id": "mcp_123", "providerId": "github", "name": "Work GitHub", "slug": "work-github", "transport": "http", "authMode": "token", "hasCredentials": true, "enabled": true, "status": "connected", "tools": [], "toolCount": 0, "createdAt": "<ISO-8601>", "updatedAt": "<ISO-8601>" } }
```

### 8. `PATCH /api/connectors/:id`

**Purpose and application use:** Updates an existing connector; used by `updateMcpConnector` in the web connector mutation.

**Authentication:** None in the route.

**Request:** Path parameter `id` is a required non-empty string. No query parameters. JSON body may contain any subset of `name` (1–120 characters), `enabled` (boolean), `url`, `command`, `bearerToken`, `oauthClientId`, `oauthClientSecret`, `oauthScopes` (strings), `args` (string array), `authMode` (`oauth | token | headers | stdio`), `headers`, and `env` (string-to-string records). All body fields are optional; `providerId`, `presetId`, and `testOnCreate` are not accepted by this update schema.

**Response and status codes:** `200` `{ connector: McpConnectionPublic }`; `404` `{ error: "Connector not found." }`; `400` `{ error: string }` for update errors, scrubbed for MCP secrets. Schema validation failure returns `422`; exact body is **Needs verification**.

**Example:**

```http
PATCH /api/connectors/mcp_123
Content-Type: application/json
```

```json
{ "enabled": false, "name": "Work GitHub (paused)" }
```

```json
{ "connector": { "id": "mcp_123", "name": "Work GitHub (paused)", "enabled": false, "providerId": "github", "slug": "work-github", "transport": "http", "authMode": "token", "hasCredentials": true, "status": "connected", "tools": [], "toolCount": 0, "createdAt": "<ISO-8601>", "updatedAt": "<ISO-8601>" } }
```

### 9. `POST /api/connectors/:id/refresh`

**Purpose and application use:** Reconnects/tests a configured connector and refreshes its discovered tools. Called by `refreshMcpConnector` from the connector UI.

**Authentication:** None in the route.

**Request:** Required path parameter `id` (non-empty string). No query parameters or body. The incoming request abort signal is passed to the connector manager.

**Response and status codes:** `200` `{ connector: McpConnectionPublic }`; `404` `{ error: "Connector not found." }`; `502` `{ connector: McpConnectionPublic | null, error: string }` if refresh fails after the connector was found. Error text is scrubbed for secrets. Other manager errors have no explicit route response (**Needs verification**).

**Example:**

```http
POST /api/connectors/mcp_123/refresh
```

```json
{ "connector": { "id": "mcp_123", "providerId": "github", "name": "Work GitHub", "slug": "work-github", "transport": "http", "authMode": "oauth", "hasCredentials": true, "enabled": true, "status": "connected", "tools": [], "toolCount": 0, "createdAt": "<ISO-8601>", "updatedAt": "<ISO-8601>" } }
```

### 10. `POST /api/connectors/:id/oauth/start`

**Purpose and application use:** Starts OAuth for a connector. The web connector flow calls this and then handles either an immediate authorization result or a provider redirect URL.

**Authentication:** None at the API route. Provider OAuth credentials/state are managed by the MCP connector manager.

**Request:** Required path parameter `id` (non-empty string). No query parameters. Body may be omitted or be `{ "callbackOrigin"?: string }`. The callback origin is used when building the OAuth redirect URI; configured `API_PUBLIC_URL` takes precedence.

**Response and status codes:** `200` one of:

- `{ status: "authorized", connector: McpConnectionPublic }`
- `{ status: "redirect", authorizationUrl: string, state: string, callbackOrigin: string }`

`404` `{ error: "Connector not found." }`; `400` `{ error: string }` if OAuth start fails, scrubbed for secrets. Schema validation failure returns `422`; exact body is **Needs verification**.

**Example:**

```http
POST /api/connectors/mcp_123/oauth/start
Content-Type: application/json
```

```json
{ "callbackOrigin": "https://app.example.test" }
```

```json
{ "status": "redirect", "authorizationUrl": "https://provider.example/authorize?...", "state": "<oauth-state>", "callbackOrigin": "https://app.example.test" }
```

### 11. `GET /api/connectors/oauth/callback`

**Purpose and application use:** Provider redirect endpoint. It exchanges the OAuth code, refreshes the connector, and returns an HTML popup page that posts a `satyaki-mcp-oauth` message to its opener. The web app initiates the flow through endpoint 10.

**Authentication:** None at the API route; possession of the OAuth `state` and provider `code` is used by the MCP OAuth flow.

**Request:** Optional query parameters `code`, `state`, `error`, and `error_description`, all strings. No request body or required headers.

**Response and status codes:** `200 text/html` when OAuth completes. `400 text/html` when the provider supplies an error, code/state is missing, or completion fails. The popup message is `{ type: "satyaki-mcp-oauth", ok, connectorId?, error? }`; the `error` field is present for failures. Both responses set `Cache-Control: no-store`.

**Example:**

```http
GET /api/connectors/oauth/callback?code=<provider-code>&state=<oauth-state>
```

```html
HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Cache-Control: no-store
<!-- popup shows authorization result and posts {"type":"satyaki-mcp-oauth","ok":true,"connectorId":"mcp_123"} -->
```

### 12. `DELETE /api/connectors/:id`

**Purpose and application use:** Deletes a connector and removes its active connection. Called by `deleteMcpConnector` in the connector UI.

**Authentication:** None in the route.

**Request:** Required path parameter `id` (non-empty string). No query parameters, headers, or body.

**Response and status codes:** `200` `{ "deleted": true }`; `404` `{ "error": "Connector not found." }`. Other manager errors have no explicit route response (**Needs verification**).

**Example:**

```http
DELETE /api/connectors/mcp_123
```

```json
{ "deleted": true }
```

### 13. `POST /api/images/generate`

**Purpose and application use:** Streams prompt refinement, image generation, upload, and completion/error events. Used by `apps/web/hooks/queries/images.ts` through `postImageGenerateStream`.

**Authentication:** None in the route.

**Request:** No path/query parameters. JSON body:

| Field | Type | Required | Constraints / behavior |
|---|---|---:|---|
| `prompt` | string | Yes | 1–2000 characters. Service trims it and rejects a whitespace-only value as an SSE error event. |
| `steps` | integer | No | 1–8; defaults to 4. |

The current route schema does not declare `aspectRatio`, although the shared `GenerateImageRequest` type does. Whether the route should support that field is **Needs verification**; it is not part of the validated request contract currently.

**Response and status codes:** `200 text/event-stream`. Each SSE `data` value is one `ImageStreamEvent`: `refining {stage,id}`, `generating {stage,id,refinedPrompt}`, `uploading {stage,id}`, `complete {stage,id,imageUrl,key,originalPrompt,refinedPrompt}`, or `error {stage,id,message}`. Provider errors are sanitized and sent as an `error` event. Body validation failure returns `422` (verified by `routes/images.test.ts`).

**Example:**

```http
POST /api/images/generate
Content-Type: application/json
```

```json
{ "prompt": "A cabin under the northern lights", "steps": 4 }
```

```text
data: {"stage":"refining","id":"<uuid>"}

data: {"stage":"generating","id":"<uuid>","refinedPrompt":"<refined-prompt>"}

data: {"stage":"complete","id":"<uuid>","imageUrl":"https://<storage-host>/generations/<uuid>.jpg","key":"generations/<uuid>.jpg","originalPrompt":"A cabin under the northern lights","refinedPrompt":"<refined-prompt>"}

```

### 14. `POST /api/artifacts/upload`

**Purpose and application use:** Uploads an existing PDF to quarantine storage and enqueues an `upload_inspect` job. The web PDF mutation calls this endpoint using multipart form data.

**Authentication:** Required through the PDF principal mechanism above.

**Request:** `multipart/form-data`; no path/query parameters. Fields:

| Field | Type | Required | Constraints / behavior |
|---|---|---:|---|
| `chatId` | text | Yes | Trimmed; 1–128 characters matching `[A-Za-z0-9._-]`. |
| `file` | file | Yes | Non-empty; maximum 20 MiB; bytes must begin with a PDF magic header. MIME type is not independently checked by this handler. |
| `title` | text | No | Trimmed; falls back to filename without `.pdf`, then `Uploaded PDF`; truncated to 200 characters. |
| `requestId` | text | No | Used if `Idempotency-Key` is absent; otherwise a server-generated ID is used. |

Optional header: `Idempotency-Key` (preferred over form `requestId`). Authentication may use `Authorization: Bearer ...` or the session cookies described above.

**Response and status codes:**

- `202` `{ jobId, artifactId, status, deduplicated }` where `status` is a `PdfJobState` (`queued | reading | rendering | verifying | ready | failed`).
- `401` `{ errorCode: "FORBIDDEN", error: "Authentication required." }`.
- `400` with `MALFORMED_PDF` for malformed multipart, missing/non-file field, empty file, or missing PDF signature; `FORBIDDEN` for invalid `chatId`.
- `413` `{ errorCode: "FILE_TOO_LARGE", error: string }` when over 20 MiB.
- `409` `{ errorCode: <PdfErrorCode>, error: string }` for `PdfRepositoryConflictError`.
- `500` `{ errorCode: "INTERNAL_ERROR", error: "Failed to enqueue PDF upload inspection." }` for enqueue errors other than a conflict.

Storage write failures occur before the enqueue `try/catch`; their response is **Needs verification**.

**Example:**

```http
POST /api/artifacts/upload
Authorization: Bearer <signed-session-token>
Idempotency-Key: upload-req-42
Content-Type: multipart/form-data; boundary=<generated-boundary>
```

```text
chatId=chat_123
title=Quarterly report
file=<quarterly-report.pdf bytes>
```

```json
{ "jobId": "pdfjob_<id>", "artifactId": "pdf_<id>", "status": "queued", "deduplicated": false }
```

### 15. `GET /api/pdf-jobs/:jobId`

**Purpose and application use:** Reads PDF job progress. Used by the web PDF job-status query.

**Authentication:** Required through the PDF principal mechanism. The job lookup is scoped to the resolved owner ID.

**Request:** Required path parameter `jobId` (1–128 safe characters matching `[A-Za-z0-9._-]`). No query parameters or body. Optional authentication header/cookie as described above.

**Response and status codes:** `200` `PdfJobPublicStatus` JSON with `jobId`, `operation`, `state`, nullable `artifactId`, `version`, `title`, `mode`, `pageCount`, nullable `errorCode` and `errorMessage`, `updatedAt`, and optional `unchanged`, `isSigned`, `hasUnsupportedForms`, `flaggedScanPages`. Response has `Cache-Control: private, no-store`.

- `401` `{ errorCode: "FORBIDDEN", error: "Authentication required." }`
- `400` `{ errorCode: "NOT_FOUND", error: "Invalid job ID." }`
- `404` `{ errorCode: "NOT_FOUND", error: "PDF job not found." }`

**Example:**

```http
GET /api/pdf-jobs/pdfjob_123
Authorization: Bearer <signed-session-token>
```

```json
{ "jobId": "pdfjob_123", "operation": "upload_inspect", "state": "ready", "artifactId": "pdf_123", "version": 1, "title": "Quarterly report", "mode": "uploaded", "pageCount": 4, "errorCode": null, "errorMessage": null, "updatedAt": "<ISO-8601>" }
```

### 16. `GET /api/artifacts`

**Purpose and application use:** Lists up to 50 PDF artifacts belonging to one chat. Used by the web chat PDF-artifact query.

**Authentication:** Required through the PDF principal mechanism. Results are scoped to the resolved owner ID.

**Request:** Required query parameter `chatId` (non-empty string matching `[A-Za-z0-9._-]{1,128}`). No body. Optional authentication header/cookie as described above.

**Response and status codes:** `200` `{ artifacts: PdfArtifactListItem[] }`; each item has `id`, `chatId`, `title`, `mode` (`generated | uploaded`), `latestVersion`, `isSigned`, `hasUnsupportedForms`, `createdAt`, and `updatedAt`. The handler requests a fixed maximum of 50. Response has `Cache-Control: private, no-store`.

- `401` `{ errorCode: "FORBIDDEN", error: "Authentication required." }`
- `400` `{ errorCode: "FORBIDDEN", error: "Valid chatId is required." }`

**Example:**

```http
GET /api/artifacts?chatId=chat_123
Authorization: Bearer <signed-session-token>
```

```json
{ "artifacts": [{ "id": "pdf_123", "chatId": "chat_123", "title": "Quarterly report", "mode": "uploaded", "latestVersion": 1, "isSigned": false, "hasUnsupportedForms": false, "createdAt": "<ISO-8601>", "updatedAt": "<ISO-8601>" }] }
```

### 17. `GET /api/artifacts/:id`

**Purpose and application use:** Reads artifact metadata and a page of version summaries. Used by the web PDF metadata query and preview/history UI.

**Authentication:** Required through the PDF principal mechanism. Artifact and version lookups are scoped to the resolved owner ID.

**Request:** Required path parameter `id` (non-empty string; this route does not apply the upload/job safe-ID regex). Optional query parameters:

| Field | Type | Behavior |
|---|---|---|
| `chatId` | string | Optional cross-check; mismatch returns 404. |
| `beforeVersion` | string | Converted to number; only an integer is forwarded. Other values are ignored. |
| `limit` | string | Converted to number; only an integer is forwarded, otherwise defaults to 20. Repository clamps the effective value to 1–50. |

No body. Optional authentication header/cookie as described above.

**Response and status codes:** `200` `PdfArtifactMetadataResponse`: `artifact` metadata, `versions` array (`version`, nullable `parentVersion`, `pageCount`, `byteLength`, `sha256`, `changeSummary`, `jobId`, `createdAt`), and `nextCursor: number | null`. Versions are returned newest first by the repository. Response has `Cache-Control: private, no-store`.

- `401` `{ errorCode: "FORBIDDEN", error: "Authentication required." }`
- `404` `{ errorCode: "NOT_FOUND", error: "PDF artifact not found." }` for missing artifact or chat mismatch.

**Example:**

```http
GET /api/artifacts/pdf_123?chatId=chat_123&limit=10
Authorization: Bearer <signed-session-token>
```

```json
{ "artifact": { "id": "pdf_123", "chatId": "chat_123", "title": "Quarterly report", "mode": "uploaded", "latestVersion": 2, "isSigned": false, "hasUnsupportedForms": false, "createdAt": "<ISO-8601>", "updatedAt": "<ISO-8601>" }, "versions": [{ "version": 2, "parentVersion": 1, "pageCount": 4, "byteLength": 12345, "sha256": "<sha256>", "changeSummary": "Updated figures", "jobId": "pdfjob_456", "createdAt": "<ISO-8601>" }], "nextCursor": null }
```

### 18. `GET /api/artifacts/:id/versions/:version/file`

**Purpose and application use:** Returns a PDF version for inline viewing or download. Used by the PDF message card and preview panel through `getPdfVersionFileUrl`.

**Authentication:** Required through the PDF principal mechanism. Artifact and version are looked up for the resolved owner ID.

**Request:** Required path parameters: `id` (non-empty string) and `version` (non-empty string parsed as an integer >= 1). Optional query parameters: `chatId` (string; cross-checks the artifact) and `download` (string; only `1` or `true` selects attachment disposition). Optional `Range` header supports one byte range in `bytes=start-end`, `bytes=start-`, or `bytes=-suffixLength` form. No body. Optional authentication header/cookie as described above.

**Response and status codes:**

- `200` full PDF bytes with `Content-Type: application/pdf`, `Content-Length`, `Content-Disposition`, `Accept-Ranges: bytes`, `ETag`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`.
- `206` requested byte range, with `Content-Range` and `Content-Length`.
- `416` invalid/unsupported range, with `Content-Range: bytes */<size>`.
- `401` JSON `{ errorCode: "FORBIDDEN", error: "Authentication required." }`.
- `400` JSON `{ errorCode: "NOT_FOUND", error: "Invalid revision version." }` for a non-positive or non-integer version.
- `404` JSON `{ errorCode: "NOT_FOUND", error: string }` for missing artifact, chat mismatch, missing revision, or missing binary.

**Example (partial response):**

```http
GET /api/artifacts/pdf_123/versions/2/file?download=1&chatId=chat_123
Authorization: Bearer <signed-session-token>
Range: bytes=0-99
```

```http
HTTP/1.1 206 Partial Content
Content-Type: application/pdf
Content-Disposition: attachment; filename="Quarterly-report-v2.pdf"
Accept-Ranges: bytes
Content-Range: bytes 0-99/12345
Content-Length: 100
ETag: "<sha256>"

<100 PDF bytes>
```

## Source map

- Route composition and `/api` prefix: `apps/api/src/app.ts`
- Compare/chat: `apps/api/src/modules/compare/{routes,model,service}.ts`
- Connectors: `apps/api/src/modules/connectors/{routes,model,oauth-callback}.ts`
- Events: `apps/api/src/modules/events/{routes,sse-hub}.ts`
- Health: `apps/api/src/modules/health/routes.ts`
- Images: `apps/api/src/modules/images/{routes,model,service}.ts`
- PDF endpoints and authentication: `apps/api/src/modules/pdf/routes/*.ts`, `apps/api/src/common/auth/pdf-session.ts`
- Frontend call sites: `apps/web/lib/api.ts`, `apps/web/hooks/queries/*.ts`, and PDF viewer components.
