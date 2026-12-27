# Learnings

- 2026-12-27, setup: software workspace. `apps/labhinge` is the active product; the root template is separate.
- 2026-12-27, deploys: a push to the live branch that touches `apps/labhinge/**` deploys by itself in about 8 minutes, only if every check passes. `/api/version` can show the previous build for a few seconds after.
- 2026-12-27, untrusted files: never scan a whole uploaded document with a lazy or unanchored regex. Files of unclosed tags hung the server; use `elements()` in `src/lib/xlsx.ts`.
- 2026-12-27, email check: signup looks up the address's domain, so live tests with made-up domains fail. Use `delivered+tag@resend.dev`.
- 2026-12-27, scope: fix what helps the people using the app; no tidying for its own sake, and keep the colour scheme.
