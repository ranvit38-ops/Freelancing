# Patterns (copy and adapt)

Each one fixed a real bug or review finding while building Labquill.

## Tenant-scoped queries

```ts
// src/server/queries.ts: the only place that touches tenant tables
export async function getProject(s: SessionContext, id: string) {
  assertId(id, 'Project');                       // malformed id -> 404, not 500
  const [row] = await db.select().from(projects)
    .where(and(eq(projects.id, id), eq(projects.workspaceId, s.workspaceId)))
    .limit(1);
  return assertFound(row, 'Project');            // throws NotFoundInWorkspaceError
}
```
Pages catch `NotFoundInWorkspaceError` and call `notFound()`.

## Rate limits that work on Vercel (many instances)

```ts
// one atomic upsert; counters shared by every function instance
insert into rate_limits (key, count, reset_at)
  values ($1, 1, now() + ($2::int * interval '1 millisecond'))
on conflict (key) do update set
  count = case when rate_limits.reset_at <= now() then 1 else rate_limits.count + 1 end,
  reset_at = case when rate_limits.reset_at <= now() then excluded.reset_at else rate_limits.reset_at end
returning count, reset_at
```

## Auth forms that password managers understand

- Login: `type="email" autoComplete="username"`, `type="password" autoComplete="current-password"`.
- Signup: `autoComplete="username"` + `autoComplete="new-password"`.
- Reset form: include the account email in a visible read-only
  `<input name="username" autoComplete="username">` (look it up from the token)
  or the manager can't tell which login to update.
- Don't serve the app inside an iframe preview (Codespaces/IDE previews):
  password saving and the microphone are blocked there. Open it in a tab.

## React 19 wipes forms after every submit, failed ones too

A wrong password cleared the email, so the retry went out blank. Put back what
was typed (never passwords):

```tsx
function useKeepTyped(state: unknown) {
  const form = useRef<HTMLFormElement>(null);
  const typed = useRef<[string, string | boolean][]>([]);
  useEffect(() => {
    for (const [name, value] of typed.current) {
      const el = form.current?.elements.namedItem(name);
      if (!(el instanceof HTMLInputElement)) continue;
      if (el.type === 'checkbox') el.checked = value as boolean;
      else if (!el.value) el.value = value as string;
    }
  }, [state]);
  const remember = () => {
    typed.current = [...(form.current?.querySelectorAll('input') ?? [])]
      .filter((i) => i.name && i.type !== 'password' && i.type !== 'hidden')
      .map((i) => [i.name, i.type === 'checkbox' ? i.checked : i.value]);
  };
  return { formRef: form, remember }; // name it *Ref or react-hooks lint complains
}
// <form ref={formRef} action={action} onSubmit={remember}>
```

## Site owner without hardcoding an email

`OWNER_EMAIL` env var. The address alone proves nothing (anyone can sign up
with it): grant owner powers only once `emailVerifiedAt` is set, by Google
sign-in **or** a completed password-reset link. Run the "comp the owner's
workspace" step from one shared function called by every proof path; if it
lives only in the Google callback, removing Google silently drops the owner to
the free plan.

## Rows that link to several records (no nested <a>)

```tsx
<li className="relative ...">
  <Link href={`/experiments/${e.id}`}
        className="after:absolute after:inset-0 after:content-['']">{e.title}</Link>
  <Link href={`/projects/${e.projectId}`} className="relative z-10">{e.projectName}</Link>
</li>
```

## Accessibility traps axe catches

- A scrollable box (`overflow-y-auto`) needs `tabIndex={0}`, `role="region"`
  and an `aria-label`, or keyboard users can't scroll it.
- `Permissions-Policy: microphone=()` silently kills voice input; use
  `microphone=(self)` if any feature dictates.

## AI calls

- Structured output via a JSON schema; validate the result with zod again.
- Allowance: per-plan monthly count (tiny on free/trial, e.g. 20), plus a
  site-wide daily cap env var (0 = AI off). Count only successful calls.
- PDFs go to the model as document blocks (base64); text files as text.
- Imports from AI output dedupe (e.g. name + catalogue number) so a second
  upload of the same file adds nothing, and the UI says "already here".

## Calendar (Google-Calendar-like)

Hour grid at fixed px/hour, snap to 15 min, pointer-drag to create, click to
open a native `<dialog>` for edit/delete, overlapping events laid out in lanes
by a pure `layOut()` function with unit tests. Store `on_date`, `at_time`,
`end_time` as text; validate end > start on the server.

## Chat

DMs and group chats keyed by sorted participant ids joined with `.`; every
read and post re-checks that the viewer is in the key and still in the
workspace. Named groups are a separate small table keyed on that key.
Attachments open in an inline card that stays open (`<details>`), not a hover
preview.

## E2E with fakes

One `e2e/fakes.mjs` starts local stand-ins for Stripe, email, the AI API and
Google on fixed ports; the app points at them via `*_BASE_URL` env vars. Run
against a production build (`next build` standalone), not `next dev`. Unique
ids per run so reruns don't collide.

## Vercel limits

4.5 MB request body (cap uploads ~4 MB or upload direct to storage); stream
large downloads; no disk (files in Postgres or Blob); DB pool `max: 3`; cron
is a GET with `Authorization: Bearer $CRON_SECRET`, daily on Hobby.
