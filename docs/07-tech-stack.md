# 07 — Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | Full-stack in one repo; server route handlers keep API keys safe |
| Styling | **Tailwind CSS** | Fast, consistent; works well with the design skills |
| UI primitives | **shadcn/ui** (Radix) | Accessible sheets, dialogs, inputs you own the code of |
| Drag & drop | **@dnd-kit** | Debt ordering, touch-friendly |
| Animation | **Motion** (formerly Framer Motion) + SVG | River fills, sheets |
| Validation | **Zod** | Forms, API input, AI output |
| Forms | **react-hook-form** + Zod resolver | |
| DB + Auth | **Supabase** (Postgres, Auth, RLS) | Free tier, magic link + Google sign-in, RLS for per-user data |
| AI | **Gemini API** via `@google/genai` (server only) | PDF → transactions |
| PDF text | **unpdf** | Server-side text extraction |
| PWA | Web app manifest + **Serwist** service worker | Install to home screen; offline shell |
| Unit tests | **Vitest** | Engine, redactor, recurring detection |
| E2E tests | **Playwright** | Onboarding, import, river |
| Hosting | **Vercel** (Hobby to start) | Zero-config Next.js |
| Package manager | **pnpm** | |
| Error tracking | Sentry (free tier) — later | |

## Folder layout
```
src/
  app/
    (auth)/sign-in/
    (onboarding)/onboarding/[step]/
    (app)/river/  debts/  spending/  me/
    api/import/route.ts          # PDF → Gemini
  components/
    river/  debts/  import/  ui/  # ui = shadcn
  lib/
    engine/                       # PURE. no react, no db, no Date.now()
      paydays.ts  reserve.ts  cashflow.ts  waterfall.ts
      debts.ts  impact.ts  index.ts
      __tests__/
    import/
      extract-text.ts  redact.ts  gemini.ts  schema.ts  recurring.ts
      __tests__/
    db/                           # supabase clients + generated types (types.ts)
    plan/                         # DB rows → EngineInput (pure, tested) + recompute → month_plans (server)
    money.ts                      # cents helpers, CAD formatting
supabase/
  migrations/  seed.sql  tests/
docs/
CLAUDE.md
```

## Env vars
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=   # Supabase's new name for the anon key; safe in the browser
SUPABASE_SECRET_KEY=              # server only (account deletion, RLS test setup); replaces service_role key
GEMINI_API_KEY=                    # server only, paid tier
```

## Conventions
- Server Components by default; `"use client"` only for interactive pieces (river animation, drag, swipe, forms).
- Mutations via Server Actions; after any change to income/bills/debts/overrides → recompute the current month plan and `revalidatePath('/river')`.
- `lib/money.ts`: `toCents("12.34")`, `formatCAD(1234)` → "$12.34". No other file formats money.
- Generate DB types: `pnpm db:types` (= `supabase gen types --lang=typescript --schema public --remote`, hosted dev project; no Docker). The Supabase CLI targets the local database by default: pass `--remote` to commands that should hit the linked project.

## Costs (personal-project scale)
- Vercel Hobby, Supabase Free: $0.
- Gemini Flash on paid tier: cents per month at low usage. Set a budget alert.
- Domain: optional (~$15/yr).

## Bank sync later (v2) — reference
- **Plaid**: free trial for new US/Canada teams; Transactions billed per connected account per month (~$0.25–0.30 reported); higher plans have monthly minimums — confirm with Plaid sales.
- **Stripe Financial Connections (Canada)**: listed at CA$0.50 per institution per account holder per month for transactions.
- **Flinks**: starts at $500/month with a 1-year term — not for this project.
Design so a sync provider just inserts rows into `transactions` with `source = 'sync'`; nothing else changes.

## Auth setup (Supabase dashboard)
- Sign-in is email magic link only for now. Code: `src/app/(auth)/sign-in/`, `src/app/auth/confirm/route.ts`, `src/lib/db/`.
- Authentication → URL Configuration: Site URL = the main site; Redirect URLs list every origin (`http://localhost:3000/**`, `https://budget-river.vercel.app/**`).
- Recommended Magic Link email template link (works from any browser or mail app):
  `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/river`
  The default `{{ .ConfirmationURL }}` gives a `?code=` link that only works in the browser that asked for it. `/auth/confirm` handles both.
- Vercel needs `ENABLE_EXPERIMENTAL_COREPACK=1` so it uses the pnpm version pinned in `package.json`.
