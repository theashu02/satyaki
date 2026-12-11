<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Satyaki Web (`apps/web`) Engineering Rules

Follow these rules for all frontend work in `apps/web` and shared UI work in `packages/ui`.

## 1. Repository & Module Structure

- **Monorepo layout:**
  - `apps/web` — Next.js App Router frontend (React 19, TypeScript, Tailwind CSS v4, Redux Toolkit, TanStack Query v5, Eden Treaty).
  - `apps/api` — Bun + Elysia.js backend (`App` type exported for Eden Treaty).
  - `packages/ui` (`@repo/ui`) — Shared shadcn / Base UI component library (`packages/ui/src/*.tsx`, utilities in `@repo/ui/utils`).
  - `packages/types` (`@satyaki/types`) — Shared TypeScript contracts and Zod schemas.
  - `packages/ai`, `packages/mcp`, `packages/db`, `packages/cache` — Backend/shared domain packages (never import server-only packages into client components).
- **Inside `apps/web`:**
  - `app/` — App Router routes & layouts. Keep pages as Server Components by default; push `"use client"` down to the narrowest interactive leaves.
  - `components/` — Feature-organized UI components (`components/gemini/`, `components/images/`, etc.).
  - `hooks/` — Reusable React hooks; server-state hooks live in `hooks/queries/`.
  - `lib/` — Typed API client (`lib/api.ts`), canonical route definitions (`lib/routes.ts`), and pure helpers.
  - `store/` — Redux Toolkit client/workspace/streaming state (`*Slice.ts`, `selectors.ts`, `workspaceThunks.ts`).
  - `types/` — Web-only UI types (put cross-app contracts in `packages/types`).

## 2. UI Components & Design System (`@repo/ui`)

- **Always use shadcn components from `packages/ui` (`@repo/ui/*`):**
  - Reuse existing primitives: `@repo/ui/avatar`, `@repo/ui/badge`, `@repo/ui/button`, `@repo/ui/card`, `@repo/ui/code`, `@repo/ui/dialog`, `@repo/ui/dropdown-menu`, `@repo/ui/input`, `@repo/ui/loader`, `@repo/ui/popover`, `@repo/ui/separator`, `@repo/ui/sheet`, `@repo/ui/skeleton`, `@repo/ui/switch`, `@repo/ui/tabs`, `@repo/ui/textarea`, `@repo/ui/tooltip`, and `cn` from `@repo/ui/utils`.
  - If a needed primitive does not exist yet, add it to `packages/ui/src/` so every app can reuse it—never create duplicate button/modal/input primitives inside `apps/web/components/`.
- **Design tokens:** Style with the semantic tokens in `apps/web/app/globals.css` (`bg-gemini-*`, `text-gemini-*`, `border-gemini-*`, `shadow-gemini-*`) so light/dark themes stay consistent. Avoid hardcoded hex colors.

## 3. API Calls: Eden Treaty + TanStack Query

- **Typed Eden client only:** Route all backend HTTP/SSE calls through the shared Elysia Eden Treaty client (`api`) in `apps/web/lib/api.ts` (typed against `App` from `@satyaki/api`). Do not scatter raw `fetch()` calls across components.
- **TanStack Query for server state:**
  - Put all queries and mutations in `apps/web/hooks/queries/` and register query keys centrally in `apps/web/hooks/queries/keys.ts`.
  - Always pass TanStack Query's `signal` into Eden requests (`{ fetch: { signal } }`) so obsolete requests cancel automatically.
  - Configure explicit `staleTime`, `gcTime`, and bounded pagination (`useInfiniteQuery` with `maxPages` and ID deduplication) for growing feeds/lists.
  - Invalidate or update query caches cleanly on mutation success—do not mirror server entities into Redux.
- **Redux scope:** Reserve `apps/web/store/` for client workspace state, active composer/tool configuration, and live streaming buffers using keyed O(1) data structures (`order`, `byId`, `messagesById`) and memoized selectors (`store/selectors.ts`).

## 4. Modularity & Zero Duplicate Code

- **Search before creating:** Inspect `packages/ui/src/`, `packages/types/src/`, `apps/web/hooks/`, `apps/web/lib/`, and `apps/web/components/` before adding a new component, hook, schema, or helper.
- **Single source of truth:** Never duplicate validation schemas, route paths (`lib/routes.ts`), API types (`@satyaki/types`), or business helpers across files.
- **Small, composable units:** Split complex features into focused presentational components, pure helper modules, and custom hooks. Avoid god-components and copy-pasted JSX blocks.
- **On-demand loading:** Lazy-load heavy optional panels, dialogs, and secondary views via `next/dynamic` to keep route JavaScript bundles lean.

## 5. Optimal Performance & Non-Blocking Main Thread

- **Keep the UI thread non-blocking:**
  - Never run synchronous CPU-heavy loops, repeated full-list scans on keystrokes/tokens, or expensive synchronous parsing inside render paths.
  - Isolate high-frequency state (typing drafts, streaming text deltas, hover/pointer state) to local or leaf components using `React.memo`, keyed selectors, `useDeferredValue`, or `useTransition` so typing or streaming does not re-render sibling cards or the full page.
  - Offload genuinely heavy client computation to a Web Worker (or move it to `apps/api` / background workers).
- **Smooth, cheap animations & scrolling:**
  - Prefer CSS transitions/keyframes animating only GPU-composited properties (`transform`, `opacity`) at ~150–250ms. Never animate layout properties (`width`, `height`, `top`, `left`).
  - Do not apply `will-change` permanently to every list item.
  - Use `IntersectionObserver` for visibility and infinite-scroll triggers—never trigger React state updates on raw `scroll` events or every `requestAnimationFrame`.
  - Always respect `prefers-reduced-motion`.

## 6. Memory-Leak-Free & Scalable Lifecycles

- **Mandatory cleanup (React Strict Mode safe):** Every `useEffect` must clean up all side effects it creates:
  - Abort pending `AbortController` requests and close SSE/stream readers on unmount, route change, or re-trigger.
  - Clear all `setTimeout`, `setInterval`, and `requestAnimationFrame` handles.
  - Disconnect `IntersectionObserver`, `ResizeObserver`, and `MutationObserver` instances.
  - Remove `window` / `document` event listeners (`visibilitychange`, `keydown`, `resize`, `message`, etc.).
  - Revoke object URLs (`URL.revokeObjectURL`) when image previews/attachments are removed or unmounted.
- **Bound all retained state:** Cap in-memory caches, rendered lists/pages (`maxPages`), history buffers, and `localStorage`/`sessionStorage` payloads. Never retain DOM or closure references to closed modals, removed cards, or canceled streams.

## 7. Verification Before Finishing

- Run from the workspace root after changes:
  - `bun run check-types`
  - `bun run lint` (`--max-warnings 0`)
  - Relevant `bun test` suites (e.g. `bun test apps/web`)
  - `bun run build` for route/bundle/SSR changes
- Never expose backend secrets or provider keys in `apps/web` (`NEXT_PUBLIC_*` is public only).
