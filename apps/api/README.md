# API

The Bun/Elysia API starts on port `4000` by default. Set `PORT` to change it.

- `GET /health` reports API availability.
- `GET /events` opens an SSE connection.
- Import `eventHub` from the server entry point to publish typed shared events.
- Import the `App` type from `@satyaki/api` when creating an Eden Treaty client.

Run the API from the repository root with `bun run --filter @satyaki/api dev`.
