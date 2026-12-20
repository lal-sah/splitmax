# SplitMax — instructions for coding assistants

This project uses **spec-driven development with GitHub Spec Kit**. Follow `.specify/memory/constitution.md`; it overrides other guidance here.

- Any new feature or change in behavior starts with a spec: `/speckit-specify` → `/speckit-clarify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`. Specs live in `specs/NNN-feature-name/`.
- Don't write feature code without an approved `spec.md`, `plan.md` and `tasks.md` for it. Pure refactors, typo fixes and dependency bumps that change no behavior are exempt.
- Money math stays deterministic, in integer cents, in `lib/`. The AI gatekeeper never produces or changes numbers.
- The $4,172.92 Costco benchmark test must keep passing to the penny.
- Before finishing, run `npm run typecheck`, `npm test`, `npm run build` and `npm run spec:check` (CI runs the same).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
