# API

The Bun/Elysia API starts on port `4000` by default. Set `PORT` to change it.
Browser requests are allowed from `http://localhost:3000` and
`http://127.0.0.1:3000` by default. Set `CORS_ORIGIN` to a comma-separated
list of exact frontend origins in other environments, for example
`https://app.example.com`.

- `GET /health` reports API availability.
- `GET /events` opens an SSE connection.
- `POST /compare` accepts a prompt, three model IDs, and a judge model and streams typed comparison events. It reports per-model errors until model providers are configured.
- Import `eventHub` from the server entry point to publish typed shared events.
- Import the `App` type from `@satyaki/api` when creating an Eden Treaty client.

Run the API from the repository root with `bun run --filter @satyaki/api dev`.
