# 10 — How the three of us work together

## The team
| Who | Where | Job | Owns |
|---|---|---|---|
| **Aryan** | everywhere | Product owner. Makes every final decision. Carries messages between the two Claudes. | Final say |
| **Planner Claude** | claude.ai chat | Product thinking, specs, money-engine rules, UX flows, research, reviewing progress | `docs/01`–`05`, `docs/08` (content) |
| **Builder Claude** | Claude Code, in this repo | Writing code, tests, migrations; keeping docs in sync with the code | All code, `docs/06`, `docs/07`, `STATUS.md` |

The two Claudes **can't talk to each other directly** and **don't share memory**. The repo is the shared memory. Aryan carries handoffs between them by copy-paste (or by giving Planner Claude access to the GitHub repo).

## Shared files (the "whiteboard")
| File | Who writes | What |
|---|---|---|
| `docs/STATUS.md` | Builder | Current milestone, what's done, what's next, blockers. Updated at the end of every session. |
| `docs/DECISIONS.md` | Builder (logs), Planner (proposes) | Every decision with date, who decided, why. Append-only. |
| `docs/QUESTIONS.md` | Both | Open questions. Each tagged `[for Aryan]` or `[for Planner]`. Remove when answered → log answer in DECISIONS. |

## Who decides what
- **Product decisions** (what the user sees, money rules, flows, wording, scope): Planner proposes → **Aryan approves**. Builder must **not** change these on its own. If the spec is unclear or seems wrong, Builder adds a question to `QUESTIONS.md`, picks the safest temporary option, marks it `// TODO(spec):` in code, and tells Aryan.
- **Technical decisions** (libraries, file structure, query shape, refactors): Builder decides, logs in `DECISIONS.md` if it's not obvious.
- **Money engine rules** (`docs/03`): changes need Aryan's OK. Builder may only fix clear bugs where the code doesn't match the doc.

## The loop
```
1. Builder works a session → updates STATUS.md, DECISIONS.md, QUESTIONS.md
2. Builder prints a "HANDOFF FOR PLANNER" block (format below)
3. Aryan pastes it into the planning chat
4. Planner reviews → replies with a "PLANNER UPDATE" block
5. Aryan approves / edits → pastes it into Claude Code
6. Builder applies the doc changes, logs decisions, continues
```

### Format: HANDOFF FOR PLANNER (Builder writes)
```
=== HANDOFF FOR PLANNER ===
Milestone: M_ — <name>
Done this session:
- ...
Changed from spec (and why):
- ... (or "none")
Questions [for Planner]:
1. ...
Questions [for Aryan]:
1. ...
Next planned step:
- ...
Files worth reviewing: <paths>
=== END HANDOFF ===
```

### Format: PLANNER UPDATE (Planner writes)
```
=== PLANNER UPDATE (approved by Aryan: yes/no) ===
Answers:
1. ...
Doc changes:
- docs/03-money-engine.md → <exact section + new text>
New decisions to log:
- YYYY-MM-DD | <decision> | decided by Aryan | <why>
Priority for next session:
- ...
=== END UPDATE ===
```
Builder only applies a PLANNER UPDATE marked `approved by Aryan: yes`.

## Rules for both Claudes
- The docs are the contract. If code and docs disagree, stop and flag it — don't silently pick one.
- Never re-litigate a logged decision unless Aryan reopens it.
- Keep handoffs short: what changed, what's needed, what's next.
- Aryan is learning JavaScript — when introducing a new pattern or library, add a 1–2 line plain-English explanation in the handoff.
