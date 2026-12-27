# Learning loop

Use case: software (two products, see the root `CLAUDE.md`, which wins on any conflict).

This repo is public. Nothing private goes in here: no names, addresses, emails, user feedback, investor or fundraising notes.

## Layout
`.claude/` holds how you work, never user content. Code stays where the root `CLAUDE.md` puts it.

## Continuity
For work spanning sessions, keep a state file in `.claude/`: Goal, Status (ready/in-progress/blocked/done), Done, Next (one concrete step), Open questions. Read it at session start. Update it before ending. If it looks stale, ask.

## Loop
Read `.claude/learnings.md` at session start. After non-trivial work, or when asked "what did we learn":
1. What worked, what failed, what would you change?
2. For each finding: apply now, capture in `.claude/learnings.md` with date and context, or dismiss with a reason.
3. Check whether it applies to related files too.

Only capture what would change future behavior and was verified by a result or by the user.

## Evolution
- A learning that mattered twice becomes a rule in `.claude/rules/`.
- Past 30 learnings: group, promote, archive to `learnings-archive.md`.
- A rule over 50 lines: propose splitting it.
- Delete rules that turn out wrong or unused.
- Add hooks or skills only when a real need repeats.
- Ask before any structural change or new rule.

## Limits
CLAUDE.md under 100 lines. All rules under 200 lines total. Edit existing files before creating new ones.

Adapted from "Self-Improving Claude Code" by Christopher Allen (@ChristopherA), CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). Condensed and modified.
