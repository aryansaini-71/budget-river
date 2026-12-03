# Decisions log

Append-only. Format: `date | decision | decided by | why`

| Date | Decision | Decided by | Why |
|---|---|---|---|
| 2026-12-03 | Phone-first website (PWA), not a native iOS app | Aryan | Faster to build, no App Store, works on any phone |
| 2026-12-03 | Main purpose: clear plan for upcoming pay; monthly plan filled by weekly/bi-weekly/monthly paychecks | Aryan | Core user need |
| 2026-12-03 | The site decides the split; user can override any amount and add a note | Aryan | Plan without effort, flexibility when needed |
| 2026-12-03 | Waterfall: bills + essentials + debt minimums → 20% fun → $1,000 pond → 50% extra debt / 30% savings | Aryan (approved Planner proposal) | Debt-focused but sustainable |
| 2026-12-03 | Fun always gets 20%, even while the pond fills | Planner, pending Aryan review | $0 fun for ~8 weeks makes people quit |
| 2026-12-03 | Bills funded evenly per paycheck into a bills pool | Planner, pending Aryan review | One weekly paycheck can't cover rent alone |
| 2026-12-03 | Paid-off debt's minimum rolls 100% to the next debt | Planner, pending Aryan review | Faster payoff (snowball rollover) |
| 2026-12-03 | Extra paycheck months → "bonus wave" to #1 debt by default | Aryan (approved Planner proposal) | Most visible win |
| 2026-12-03 | User drags debts into payoff order | Aryan | User control |
| 2026-12-03 | No bank sync in v1; PDF statements read by Gemini AI | Aryan | Sync costs money + security burden; banks give PDFs |
| 2026-12-03 | Visual metaphor: river; each month = one level | Aryan | Shows a paycheck plan literally |
| 2026-12-03 | Onboarding: statement → last-month report → income → fixed expenses → accounts & cards → debts | Aryan (order proposed by Planner) | Statement pre-fills the forms |
| 2026-12-03 | Never store full account/card numbers or statement files | Planner | Security and privacy |
| 2026-12-03 | No Docker / no local Supabase (`supabase start`). Development uses a hosted Supabase **free-tier** project; migrations are pushed with `supabase db push`, types generated from the linked project | Aryan | Doesn't want Docker on his PC. Trade-off: RLS tests run against a hosted project, so use a separate dev/test project, never production data |
