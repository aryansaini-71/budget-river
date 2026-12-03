# Status

_Updated by Builder Claude at the end of every session._

**Current milestone:** M0 — Setup (code done on branch `m0-setup`; waiting on Aryan's accounts to finish)
**Last updated:** 2026-12-03 by Builder (session 1)

## Done
- Read all docs; checked the docs/03 worked example by hand (all numbers match); 17 questions in QUESTIONS.md
- Decision: no Docker, so dev uses a hosted Supabase free-tier project (DECISIONS, CLAUDE.md, docs/06, docs/07 updated)
- Project skills installed after review: `supabase`, `supabase-postgres-best-practices`, `vercel-react-best-practices` (pinned in `skills-lock.json`)
- Next.js 16 app scaffolded (TS, Tailwind 4, App Router, `src/`), shadcn/ui (Radix)
- Vitest + Playwright set up. `pnpm lint`, `pnpm typecheck`, `pnpm test` (4 unit tests) and `pnpm test:e2e` (3 phone-size browser tests) all pass
- Magic-link sign-in written: `/sign-in` → email → `/auth/confirm` → `/river` (placeholder showing your email + Sign out). Signed-out visitors are sent to `/sign-in`
- 3 local commits on `m0-setup` (not pushed)

## Not done / not verified
- **Real sign-in is untested**: there are no Supabase keys yet
- Vercel deploy, and the "sign in on your phone" check
- Google sign-in (see QUESTIONS: ship magic link first?)
- Superpowers plugin (Aryan installs it with `/plugin`)

## Next (Aryan's steps, then Builder)
1. Create a Supabase project (free tier, region Canada Central if offered) → put URL + publishable key in `.env.local` (template: `.env.example`)
2. Supabase → Authentication → URL Configuration: Site URL `http://localhost:3000`; Redirect URLs `http://localhost:3000/**` (add the Vercel URL later)
3. Optional but recommended: Authentication → Email Templates → Magic Link: change the link to
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/river`
4. Builder: test the real sign-in, `supabase link`, then deploy to Vercel (Aryan connects the GitHub repo and adds the env vars)
5. Then M1: the money engine, test-first

## Blockers
- Supabase and Vercel accounts/projects (Aryan)
