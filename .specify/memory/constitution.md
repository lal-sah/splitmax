<!--
Sync Impact Report
- Version: (template) → 1.0.0
- Added principles: I. Deterministic Money Math; II. AI Is Advisory Only;
  III. Rules Are Data With Provenance; IV. Benchmark-First Testing;
  V. Honest Savings UX; VI. Privacy & Simplicity
- Added sections: Technology Constraints; Development Workflow; Governance
- Templates: plan-template.md "Constitution Check" gates map to principles I–VI (no edits needed)
- Follow-up TODOs: none
-->

# SplitMax Constitution

## Core Principles

### I. Deterministic Money Math (NON-NEGOTIABLE)

Every number a user sees (charges, gift card amounts, rewards, totals, effective rates) MUST come
from deterministic code in `lib/`, computed in integer cents. Rates are percents rounded to four
decimals before use. Rounding happens once per reward segment. The rule audit
(`lib/audit.ts`) MUST check that every plan applies each order dollar exactly once and that all
totals reconcile, and it MUST reject any plan that fails.

*Rationale*: users act on these numbers with real money; a wrong penny erodes trust in all of them.

### II. AI Is Advisory Only

The AI gatekeeper MAY add warnings and MAY ask for a payment method to be removed (which
triggers a deterministic re-solve). It MUST NOT produce, change or "verify" any number. If the AI
is disabled, slow, failing or returns invalid output, the plan MUST still render with the
rule-based checks and a note saying the AI check did not run. API keys stay server-side; AI calls
are cached and rate-limited; the AI is called only for multi-card, gift card or special-item plans.

*Rationale*: language models are useful for spotting risk but unreliable at arithmetic and at
knowing current card terms.

### III. Rules Are Data With Provenance

Card and merchant rules live as data in `lib/rules/`, never as special cases inside the solver.
Every rule carries `lastVerified` (ISO date or `null`). Unverified rules MUST be visibly marked in
the UI. A change to a rule's value MUST say where the new value came from (issuer or merchant
terms page) in the commit or pull request description.

*Rationale*: card terms change constantly; data with dates can be audited and updated without
touching the math.

### IV. Benchmark-First Testing (NON-NEGOTIABLE)

The spec's $4,172.92 Costco.com benchmark MUST pass to the penny at all times ($506.50 total,
12.14% on order, 12.06% on outlay). Every functional requirement in a feature spec MUST have at
least one automated acceptance test, written from the spec's acceptance scenarios before or
alongside the implementation. Changes to solver, rewards or audit logic MUST add or update tests
for the behavior they change. CI (type-check, tests, build, spec check) MUST pass before merge.

### V. Honest Savings UX

Savings MUST be shown first (hero banner → charge summary → playbook) and MUST be fair: baselines
get the same membership rewards the user would earn anyway; one-time bonuses are shown separately
from recurring rewards; leftover gift card balances are disclosed. Uncertain earnings
(category-code dependent, unclear gift card terms) MUST be labeled where the number appears. The
site MUST state that results are estimates, not financial advice.

### VI. Privacy & Simplicity

SplitMax MUST NOT collect card numbers, CVVs or bank credentials. Wallet settings stay in the
browser unless a spec explicitly introduces accounts. New runtime dependencies, services or
storage MUST be justified in the plan's Complexity Tracking table. Prefer the smallest change that
meets the spec.

## Technology Constraints

- Next.js (App Router) + React + TypeScript (strict) + Tailwind CSS; Vitest for tests.
- Node.js: released versions 20.9–26 (`package.json` engines, `.nvmrc` = 22). No pre-release Node.
- Hosting: Vercel. Secrets only in environment variables (`GEMINI_API_KEY`, `GEMINI_MODEL`).
- Server input MUST be validated with the schemas in `lib/schema.ts`.

## Development Workflow

1. **Specify**: every feature or behavior change starts with `/speckit-specify`, producing
   `specs/NNN-feature-name/spec.md`. Small fixes that change no behavior (typos, refactors with
   unchanged tests, dependency bumps) are exempt.
2. **Clarify**: resolve every `[NEEDS CLARIFICATION]` marker (`/speckit-clarify`) before planning.
3. **Plan**: `/speckit-plan` writes `plan.md` and MUST pass the Constitution Check.
4. **Tasks**: `/speckit-tasks` writes `tasks.md`; test tasks come before implementation tasks.
5. **Implement**: `/speckit-implement`; tick tasks as they're done; set the spec's
   `**Status**: Implemented` when all tasks are complete.
6. **Gate**: CI runs `npm run typecheck`, `npm test`, `npm run build` and `npm run spec:check`.

## Governance

This constitution supersedes other practices in this repository. Amendments are made with
`/speckit-constitution`, recorded in the Sync Impact Report at the top of this file, and versioned
with semantic versioning: MAJOR for removing or redefining a principle, MINOR for adding one,
PATCH for clarifications. Reviews of every pull request MUST check compliance with these
principles; any deviation MUST be justified in the plan's Complexity Tracking table.

**Version**: 1.0.0 | **Ratified**: 2026-12-20 | **Last Amended**: 2026-12-20
