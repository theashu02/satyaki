# Build from repository root:
#   docker build -f apps/worker/Dockerfile -t satyaki-worker .
FROM oven/bun:1.4.4-alpine AS base
WORKDIR /app

FROM base AS prepare
COPY . .
RUN bunx turbo@2.11.14 prune @satyaki/worker --docker

FROM base AS builder
COPY --from=prepare /app/out/json/ .
RUN bun install --frozen-lockfile
COPY --from=prepare /app/out/full/ .
RUN bunx turbo run build --filter=@satyaki/worker

FROM oven/bun:1.4.4-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder --chown=bun:bun /app/apps/worker/dist ./apps/worker/dist

USER bun

CMD ["bun", "apps/worker/dist/index.js"]
