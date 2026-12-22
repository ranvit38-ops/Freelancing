# Labhinge

Turn experiments into a living research record.

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/ranvit38-ops/Freelancing?ref=claude/keen-ritchie-708xat)

In the codespace terminal run `bash .devcontainer/setup.sh`, open the port 3001
popup, and log in as `demo@labhinge.test` / `demo-password-1`.

Labhinge is a research workflow system for university labs. It connects
**Project → Experiment → Protocol → Samples → Data → Results → Interpretation →
Next steps** into one structured, persistent record, then helps researchers read
that record and communicate it.

It is not a chatbot with a database attached. The workspace is the product; AI
appears only at specific points (analyse an experiment, ask a project), always
citing the records it was given.

---

## Running it

New to this? **[RUNNING.md](RUNNING.md)** is the step-by-step version, including
why `localhost:3001` will not work unless you run the app yourself.
Payments setup lives in **[BILLING.md](BILLING.md)**.

```bash
npm install && npm run setup && npm run dev
```


Requires Node 20+ and PostgreSQL 14+ (Supabase connection strings work
unchanged).

```bash
cp .env.example .env.local          # set DATABASE_URL
npm install
npm run db:push                     # apply the schema
npm run db:seed                     # optional: fictional demo lab
npm run dev                         # http://localhost:3001
```

The seed creates a demo workspace you can log into:

```
demo@labhinge.test / demo-password-1
```

`npm run db:seed` **truncates** `users` and `workspaces` first. Never run it
against a database holding real records.

### Checks

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

`npm test` runs unit tests everywhere and, when `DATABASE_URL` is set, the
workspace-isolation integration tests against a real database. CI provides one.

---

## Architecture

```
src/
  app/                     routes (App Router)
    (auth)/                login, signup, password reset
    (app)/                 the workspace, everything behind a session
    api/                   file upload/download, PPTX export
  components/              config-free UI; primitives live in ui.tsx
  db/                      Drizzle schema, SQL migrations, demo seed
  lib/                     pure logic, no I/O, all unit tested
  server/
    auth.ts                session cookies (SHA-256 hashed tokens)
    authz.ts               requireSession, the single entry point
    not-found.ts           NotFoundInWorkspaceError
    queries.ts             the ONLY place that touches the database
    storage.ts             file storage adapter (local disk today)
    actions/               server actions, one file per area
    ai/                    retrieval → prompt → validated output
```

**The rule that matters:** every function in `server/queries.ts` takes a
`SessionContext` and filters on `session.workspaceId`. There is no "load by id"
that skips that predicate. A guessed UUID from another lab returns nothing, and
`src/server/queries.integration.test.ts` proves it against a real database -
cross-workspace reads, writes, listings, search and comparison are all covered.

Pure logic lives in `src/lib/` so it can be tested without a database:
completeness checking, comparison diffs, research memory, CSV description,
chart geometry, and the research-update draft.

---

## What the AI does and does not do

- It is given a **bounded, plain-text rendering** of specific retrieved records
  (`server/ai/context.ts`), never database access, never raw data rows. Only
  descriptive column statistics are sent.
- Output is **schema-validated** before it is shown. A malformed response is an
  error, not a rendered guess.
- Every response is stored in `ai_generations` with the evidence it was given.
- Observations, inferences and suggestions are **labelled separately** in the UI.
- AI output is **never written into the scientific record** automatically.
- Without `ANTHROPIC_API_KEY`, AI features say they are not configured. They
  never fabricate a result to fill the gap.

**Research memory and the "needs attention" list are deliberately not AI.** Both
are derived from the structured record, so every line traces to an experiment
someone actually wrote, and both work with no API key at all.

The AI chatbot is deliberately *not* the front door. It appears at specific
points, analyse an experiment, ask a project, because a workspace that
understands your records is the product; a chat box on top of a database is not.

---

## Security

- Passwords: scrypt (Node crypto), per-password salt, constant-time compare.
- Sessions: 32 bytes of entropy; only the SHA-256 hash is stored; httpOnly,
  SameSite=Lax, Secure in production.
- Login costs the same for unknown emails, so the form cannot enumerate accounts.
- Authorisation is server-side in the data layer, never in the browser.
- Files are served through `/api/files/[id]` with a membership check and
  `Content-Disposition: attachment`, never from a public bucket URL.
- Uploads are extension-allowlisted and capped at 25 MB. Storage keys are
  generated, never taken from the filename, and path traversal is rejected.
- Research data is never used to train models.

**Next step for defence in depth:** Postgres row-level security. The data layer
is already the single choke point, so adding RLS is additive, not a rewrite.

---

## What is not built yet

Stated plainly rather than stubbed with buttons that do nothing:

- **Legacy `.xls`** (pre-2007 binary) is stored but not parsed. `.xlsx` and
  CSV/TSV are parsed into datasets.
- **Live-key AI.** The AI path is covered end to end against a stubbed
  transport, retrieval, prompt, JSON extraction, schema validation, evidence
  filtering, persistence and workspace refusal. The network call itself is the
  only uncovered line.
- **Full-text search.** Search is `ILIKE` across the record, fast and honest at
  lab scale. A `tsvector` column is the upgrade when a lab has thousands of runs.
- **Two-way Drive sync.** Files can be imported from Google Drive (copied in,
  picked with the `drive.file` scope) and Drive links can be pasted, but later
  edits in Drive do not flow back. OneDrive import is not built.
- **Websocket chat.** Chat polls every two seconds, which is live enough for
  a lab; websockets are the upgrade if that ever is not.
- **Instrument and ELN integrations.** Absent until there is a real client and
  real API docs.

## Collaboration, links and literature

- **Workspaces and invitations.** Anyone can start a lab; owners and admins
  invite by email. The link carries a token whose hash alone is stored, so a
  database leak cannot be used to join a lab. Accepting works signed-in or
  signed-out, a new account created from an invite joins that workspace rather
  than an empty one. A user in several labs gets a switcher, and the selected
  workspace is re-checked against membership on every request.
- **Uploads.** Drop files onto the experiment, or click to choose. Several at
  once upload in sequence so each failure names its own file.

- **Discussion** on every experiment and project, threaded one level deep,
  stored with the record so the reasoning survives the run. Not real-time:
  a lab conversation happens over days, and websockets would add
  infrastructure for a problem nobody has yet.
- **Link attachments.** Paste a Google Drive, Docs, Dropbox, OneDrive,
  SharePoint, Notion, figshare, Zenodo, DOI, YouTube or Vimeo URL, or any link
 , and it lands beside the experiment. Videos embed and play inline (via
  youtube-nocookie, so a lab's viewing does not feed ad profiles).
  Labhinge **stores the link, it does not copy the file**:
  reading a private Drive document needs OAuth and a Google Cloud project per
  deployment, and almost every lab file is private, so a sync would fail for the
  common case while breaking your sharing rules.
- **Literature.** Live PubMed search through NCBI E-utilities (no key needed;
  `NCBI_API_KEY` only raises the rate limit). Save papers to a project, and the
  LabBot is handed them alongside your records, it may cite **only** a
  PMID it was given, and published work is labelled separately from your own
  results. If PubMed is unreachable the UI says so; it never invents a citation.

## How things connect

The point of Labhinge is that nothing is an island:

- **Files** (`/files`) lists every upload beside the experiment that produced it
  and the project it belongs to, the thing a shared drive cannot tell you. A
  parsed CSV or spreadsheet links straight to its dataset and chart.
- **Protocols** show which experiments used each version, so "what changed
  between v3 and v4" has an answer and a list of affected runs.
- **Samples** link back to every experiment that consumed them.
- **Needs attention** (`/actions`) derives concrete next steps from the record -
  a finished run with no conclusion, a run left in progress for a fortnight, a
  protocol nothing references. It is mechanical, not AI, so it is always
  available and always explainable, and it only ever comments on the
  *documentation*, never on the science.

## Extending it

The seams are already in place: `server/storage.ts` for S3/Supabase Storage,
`server/ai/context.ts` for richer retrieval, `db/migrations/` for schema
changes. Integrations (Drive, OneDrive, ELNs, instruments) are deliberately
absent until there is a real client and real API docs.
