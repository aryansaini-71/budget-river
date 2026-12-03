# 09 — Claude Code skills for this project

Install **only what the current milestone needs** — too many active skills fight each other and fill the context. Read every SKILL.md before installing (third-party skills can contain prompt injection; Snyk found it in a large share of the skills it tested).

Two ways to install:
- `npx skills add <owner/repo> --skill <name>` → installs into the project (`.claude/skills/`), shared with anyone who clones the repo.
- `/plugin marketplace add <owner/repo>` then `/plugin install <plugin>@<marketplace>` inside Claude Code.

## Core (install in M0, keep all project)

| Skill | What it's for here | Install |
|---|---|---|
| **Superpowers** (obra) | Brainstorm → spec → plan → TDD → review loop. Its strict red-green TDD is exactly what the money engine needs. | `/plugin install superpowers@claude-plugins-official` |
| **supabase** + **supabase-postgres-best-practices** | Migrations, RLS, auth, query/schema rules | `npx skills add supabase/agent-skills` |
| **vercel-react-best-practices** | React/Next.js performance rules | `npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices` |

## By milestone

| Milestone | Skill | Why | Install |
|---|---|---|---|
| M1 engine | Superpowers `test-driven-development` | Engine is test-first | (in Superpowers) |
| M2 DB | `supabase` | RLS policies + migrations done right | (core) |
| M3 river UI | **frontend-design** (Anthropic) | Distinctive app UI, avoids generic AI look | `npx skills add anthropics/skills --skill frontend-design` |
| M3 river UI | **emil-design-eng** (Emil Kowalski) | Animation timing/easing for the river fill, sheets, swipe cards | `npx skills add https://github.com/emilkowalski/skills` |
| M4 import | **gemini-api-dev** (Google) | Current Gemini SDK (`@google/genai`), current model names, structured output | `npx skills add google-gemini/gemini-skills --skill gemini-api-dev` |
| M3–M6 testing | **webapp-testing** (Anthropic) | Playwright checks + screenshots of real flows | `npx skills add anthropics/skills --skill webapp-testing` |
| M6 audit | **web-design-guidelines** (Vercel) | Accessibility/UX audit, 100+ rules | `npx skills add vercel-labs/agent-skills --skill web-design-guidelines` |
| M6 security | **Trail of Bits** `differential-review`, `insecure-defaults` | Security review of changes before shipping money data | `/plugin marketplace add trailofbits/skills` → `/plugin menu` |
| M6 landing | **taste-skill** (Leonxlnx) | Marketing/landing page polish | `/plugin marketplace add Leonxlnx/taste-skill` → `/plugin install taste-skill@taste-skill` |

## Note on taste-skill
taste-skill is built for **company/marketing websites**: it classifies the business, plans the page screen by screen, pulls real photos and brand icons, and checks the result in a headless browser. That's great for the public landing page (M6) but not for the app's river/forms. For the app UI use **frontend-design** + **emil-design-eng**, and run **web-design-guidelines** as the reviewer. It needs Node 22+ and Chrome/Edge/Chromium. Its minimalist variants (e.g. `minimalist-ui`) now live in a separate `taste-skill-classics` repo if you want a calmer look.

## Skills to make yourself (with `skill-creator`)
After M1, turn repeated work into project skills:
1. **`engine-change`** — "When changing the money engine: update `docs/03`, add a failing test, implement, run the worked example, check sum-of-channels property."
2. **`new-table`** — "Migration + RLS policies + RLS test + regenerate types."
3. **`import-bank-sample`** — "Add a fake statement sample for a bank, update redactor tests."

## Where to find more
- `npx skills find <query>` (skills CLI search)
- skills.sh directory
- github.com/travisvn/awesome-claude-skills · github.com/VoltAgent/awesome-agent-skills
