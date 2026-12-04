# CLAUDE.md — BudgetRiver

Read this first in every session. Detailed specs live in `/docs`.

## What we're building
A phone-first budgeting website (installable PWA) that turns each month's income into a clear plan.
Every paycheck is shown as water flowing into a **river** that splits into channels:
**Bills reserve → Fun (20%) → Safety pond → Extra debt / Savings** (exact rules in `docs/03`).
Main goal: get users out of debt, save more, spend less. Public sign-up; the author uses it long-term too.

## Team (read `docs/10-team-workflow.md`)
Three of us: **Aryan** (owner, final say), **Planner Claude** (claude.ai chat — product, specs, money rules) and **you, Builder Claude** (Claude Code — code, tests, keeping docs in sync).
You and Planner can't talk directly; Aryan carries messages. The repo is our shared memory:
- Start of session: read `docs/STATUS.md`, `docs/QUESTIONS.md`, recent `docs/DECISIONS.md`.
- **Don't change product decisions or money rules yourself** — add a `[for Planner]` or `[for Aryan]` question instead.
- Apply a `PLANNER UPDATE` block only if it says `approved by Aryan: yes`.
- End of session: update `STATUS.md`, log decisions, and print a `HANDOFF FOR PLANNER` block (format in `docs/10`).

## Doc map
| File | Read when working on |
|---|---|
| `docs/01-product.md` | Scope, features, what's in/out of MVP |
| `docs/02-onboarding.md` | Sign-up flow and setup forms |
| `docs/03-money-engine.md` | The split / waterfall math (**source of truth for all numbers**) |
| `docs/04-river-ui.md` | Screens, the river visual, interactions |
| `docs/05-statement-import.md` | PDF upload → AI extraction → swipe cards → wasted-money report |
| `docs/06-data-model.md` | Database tables, RLS |
| `docs/07-tech-stack.md` | Stack, folder layout, conventions |
| `docs/08-roadmap.md` | Build order and milestones |
| `docs/09-skills.md` | Which Claude Code skills to use for which phase |
| `docs/10-team-workflow.md` | How Aryan, Planner and Builder coordinate; handoff formats |
| `docs/STATUS.md` · `DECISIONS.md` · `QUESTIONS.md` | Shared whiteboard — read at start, update at end |

## Non-negotiable rules
1. **Money is integer cents** (`amount_cents: number`). Never floats for money. Format only at the UI edge.
2. **The money engine is pure TypeScript** in `src/lib/engine/` — no React, no DB, no `Date.now()` inside (pass dates in). Every function is unit-tested. Write the test first.
3. **Every table has `user_id` and Row Level Security on.** No table ships without an RLS policy and a test that user A can't read user B's rows.
   Two exceptions (decided 2026-12-03): `profiles` uses `user_id` as its primary key (still RLS, owner only), and `challenges` is a global read-only list with no `user_id` (RLS: authenticated users may only `select`).
4. **Never store full card or account numbers.** Bank name, nickname, type, last 4 digits only.
5. **Uploaded statement PDFs are never stored.** Process in memory, redact, extract, discard. See `docs/05`.
6. **Secrets stay server-side.** Gemini and Supabase service keys are only used in route handlers / server actions. Nothing secret in `NEXT_PUBLIC_*`.
7. **Phone-first.** Design at 390px wide first; desktop is a stretched phone layout, not a separate design.
8. **The site decides, the user can override.** Any allocation can be edited and given a note; overrides are stored, never silently recalculated away.
9. Currency is **CAD** by default; dates in the user's local timezone (`America/Edmonton` for the author). Store dates as `date`, timestamps as `timestamptz`.

## Commands (fill in once scaffolded)
```bash
pnpm dev          # local dev
pnpm test         # vitest unit tests (engine lives here)
pnpm test:e2e     # playwright
pnpm test:db      # RLS + RPC integration tests against the hosted dev project (needs SUPABASE_SECRET_KEY)
pnpm lint && pnpm typecheck
pnpm supabase db push      # apply new migrations to the linked hosted dev project
pnpm db:types              # regenerate src/lib/db/types.ts from the linked dev project
```

**No Docker, no local Supabase** (decided 2026-12-03). Development uses a **hosted free-tier Supabase dev project**.
- Never run `supabase start` / `supabase db reset` (local) or anything that needs Docker.
- Migrations still live in `supabase/migrations/` and go up with `supabase db push`. `supabase db reset --linked` wipes the hosted dev DB: ask Aryan first.
- The dev project holds test data only. Production (later) is a separate project.
- RLS tests run as integration tests (Vitest) against the dev project, with two throwaway test users.

## Workflow
- Before coding a feature: read its doc, then write/update a short plan.
- Small commits, one feature per branch. Run `pnpm lint && pnpm typecheck && pnpm test` before every commit.
- If a doc and the code disagree, stop and ask — then update the doc.
- When you change the engine's behaviour, update `docs/03-money-engine.md` in the same commit.
