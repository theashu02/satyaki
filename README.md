# Satyaki

Satyaki is a Bun workspace managed with Turborepo.

## Workspace

- `apps/web` — Next.js web application.
- `apps/api` — Bun/Elysia API with a health route, SSE fan-out, and an Eden Treaty app type.
- `apps/docs` — the existing Next.js documentation starter.
- `packages/db` — Drizzle ORM, Neon client, schema, and migration commands.
- `packages/ai` — model registry, Judge prompts, and Zod input/output schemas.
- `packages/cache` — Valkey client factory, prompt cache helpers, and fixed-window rate limiter.
- `packages/types` — shared SSE event contracts.

## Getting started

Install workspace dependencies with Bun:

```sh
bun install
```

Run the web and API apps:

```sh
bun run dev
```

The API listens on port `4000` by default. Configure `DATABASE_URL` for the Neon
database and `VALKEY_URL` for Valkey before creating their clients. Set
`NEXT_PUBLIC_API_URL` to point the web app at a non-default API URL.

Database migrations can be generated and applied from the workspace:

```sh
bun run --filter @satyaki/db db:generate
bun run --filter @satyaki/db db:migrate
```
