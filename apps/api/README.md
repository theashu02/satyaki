# API

The Bun/Elysia API starts on port `4000` by default. Set `PORT` to change it.
Browser requests are allowed from `http://localhost:3000` and
`http://127.0.0.1:3000` by default. Set `CORS_ORIGIN` to a comma-separated
list of exact frontend origins in other environments, for example
`https://app.example.com`.

- `GET /api/health` reports API availability.
- `GET /api/events` opens an SSE connection.
- `POST /api/compare` and `POST /api/chat` accept a prompt and optional model and connector IDs. Both routes stream typed events through the same compare service.
- See [docs/API.md](./docs/API.md) for the complete API reference, request/response schemas, authentication flow (`pdf-session.ts`), and architecture diagrams.
- Import `eventHub` from the server entry point to publish typed shared events.
- Import the `App` type from `@satyaki/api` when creating an Eden Treaty client.

Run the API from the repository root with `bun run --filter @satyaki/api dev`.

The API composes its dependencies in `src/services.ts`. Chat model calls go through
`@satyaki/ai` and use the selected tools supplied by `@satyaki/mcp`. The default
file connector store requires one writer per store path. Deploy the full `dist/` directory
when using the bundled server so Bun can load the storage and upload-validation workers.
