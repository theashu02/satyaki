# Write the simplest correct solution

Make the smallest readable change that fully solves the requested problem. Preserve existing behavior unless the task explicitly changes it. When two solutions meet the same requirements, choose the one with fewer moving parts.

## Before editing

- Read the relevant code, callers, tests and package scripts. Check installed versions before relying on a runtime or SDK feature.
- Identify the exact behavior to change and what must keep working. For a simple task, proceed directly without a long plan.
- Reuse existing project utilities, components and conventions when they fit. Keep unrelated files and user edits untouched.

## Keep the implementation direct

- Start with a straightforward function or component. Keep one-off logic local. Extract a helper when it removes meaningful duplication, isolates a tricky rule or makes the caller easier to read.
- Skip speculative features, configuration flags, pass-through wrappers, factories and extra layers. Every new abstraction should solve a problem present in this task.
- Prefer clear names, early returns and ordinary control flow. A readable loop beats a dense chain of array methods. Never trade clarity for a lower line count.
- Prefer standard APIs and installed libraries when they cover the requirements. Add a dependency only when it clearly reduces complexity or risk.
- Let TypeScript infer obvious local types. Keep useful public contracts, narrow unknown inputs and avoid casts that hide errors.
- Comment on constraints and surprising decisions. Skip comments that repeat the code.

## Protect behavior and performance

- Preserve public signatures, return shapes, error semantics, authorization, validation, cancellation, timeouts, retries and resource cleanup during refactors. Check affected callers before changing any contract.
- Handle errors where recovery is possible. Keep missing data distinguishable from permission failures and service outages.
- Choose data structures for the actual workload. Address unnecessary I/O, repeated scans, large copies and blocking work first. Bound concurrency for large batches.
- Add caching, memoization, queues or workers only for a demonstrated need. Explain the bottleneck and verify the improvement before claiming a speedup.

## Apply this to the stack

- **Bun and Elysia** — Use built-in APIs and existing route schemas where they preserve behavior. Keep simple handlers direct. Avoid duplicating validation already guaranteed at the boundary.
- **Next.js and React** — Reuse shared UI and the existing data access layer. Derive values during rendering where possible. Add effects, client boundaries and custom hooks only when needed.
- **Storage and AI providers** — Keep provider-specific details local. For example, before replacing an image parser with an SDK, verify supported formats, malformed input handling, resource limits and whether callers expect a synchronous result.

## Styling and CSS modules (`css/`)

- Keep component, page, and layout Tailwind class strings in dedicated TypeScript style files under `apps/web-satyaki/css/` using camelCase filenames (`css/layout.styles.ts`, `css/auth.styles.ts`, `css/dashboard.styles.ts`).
- Export `SCREAMING_SNAKE_CASE` `as const` objects (for example `AUTH_FORM_STYLES`, `DASHBOARD_PAGE_STYLES`) and import them in components via `@/css/<feature>.styles`.
- Compose conditional or prop-driven overrides with `cn(...)` from `@repo/ui/utils` instead of writing long inline class strings in JSX.
- Always write complete static Tailwind class strings in `css/*.styles.ts` (never dynamically concatenate class fragments) and style with the semantic tokens from `app/globals.css` so light and dark themes stay consistent.

## Before finishing

1. Review the diff. Remove unused code, redundant branches and abstractions that add no clarity.
2. Run the smallest relevant tests and type check using existing project scripts. Cover the changed behavior and a likely failure case. Add a focused regression test for a bug when practical.
3. Report what changed, what passed and anything unverified in a few lines. Never claim a check ran if it did not.

Stop when the requested behavior works and the relevant checks pass. If the existing code already meets the request, explain why and leave it alone.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
