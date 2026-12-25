# Putting Labhinge on the internet

Two ways, both tested: **Vercel** (free for a non-commercial pilot) or
**Render** (about $8.25 a month, one always-on server). Payments are Stripe on
either; BILLING.md has those steps.

## Free preview for mentors and testers ($0, about 25 minutes)

Vercel's free plan + Neon's free database + Resend's free tier. Allowed on
Vercel's free plan because nobody pays yet. Don't send testers a Codespace:
it stops when idle and the link dies.

1. **Neon** (neon.com): sign up, make a project named `labhinge`, region US
   East. Connect → copy the **pooled** string (`-pooler` in the host).
2. **Two secrets**: in any terminal run `openssl rand -base64 32` and
   `openssl rand -hex 24`. Keep both.
3. **Resend** (resend.com): sign up **with your own email**. API Keys →
   Create, Sending access → copy it (shown once).
4. **Vercel** (vercel.com, sign up with GitHub): Add New → Project → import
   this repository, branch `claude/keen-ritchie-708xat`, **Root Directory
   `apps/labhinge`**. Before Deploy, add these Environment Variables:

   ```
   DATABASE_URL             the Neon pooled string
   LABHINGE_ENCRYPTION_KEY  the base64 secret
   CRON_SECRET              the hex secret
   LABHINGE_PILOT_MODE      1
   LABHINGE_OWNER_EMAIL     your own email
   LABHINGE_CONTACT_EMAIL   your own email
   LABHINGE_LEGAL_NAME      your legal name (or your LLC)
   LABHINGE_GOVERNING_LAW   your US state, e.g. Texas
   RESEND_API_KEY           the Resend key
   EMAIL_FROM               Labhinge <onboarding@resend.dev>
   ```

5. **Deploy**, open the `*.vercel.app` link, sign up with the same email you
   used for Resend, then Settings → Email → **Send a test email**.
6. **Become the owner**: log out → Forgot password → click the emailed link.
   `/owner` opens.
7. **Click through everything yourself** (project, experiment, protocol,
   upload, invite, chat, phone) before anyone else sees it.

What testers should know, because the free setup has real limits:

- **Emails only reach you.** Resend's free `onboarding@resend.dev` sender only
  delivers to the address that owns the Resend account. Invitations still
  show a link: copy it and send it yourself. If a tester forgets their
  password, they ask you. Fix: a ~$10 domain verified in Resend (next section).
- **AI shows "not configured"** until `ANTHROPIC_API_KEY` is set. $5 of
  credit with a $5 spend limit at console.anthropic.com covers a pilot.
- **Each lab starts empty** (the demo data is only in the Codespace) and
  **files are 4 MB at most** on Vercel.

After changing any variable: Deployments → ⋯ → **Redeploy**.

### Automatic updates

Every push to `claude/keen-ritchie-708xat` that changes this folder runs the
checks, and if they all pass GitHub puts it live, migrations included (the
`deploy` job in `.github/workflows/labhinge.yml`). A failed check means nothing
is deployed. It needs one secret, once:

1. Vercel → Account Settings → Tokens → create one for the `labhinge` team.
2. GitHub → this repository → Settings → Secrets and variables → Actions → New
   repository secret, named `VERCEL_TOKEN`.

Without the secret, or once the token expires, nothing deploys: the job warns
when there is no secret and fails when the token is refused.

- Don't also connect the repository under Vercel → Settings → Git. That would
  deploy every push twice, the first time without waiting for the checks.
- To undo a bad update: Deployments → the last good one → **Instant Rollback**.
- By hand, from the repository root and not this folder: `vercel deploy --prod`.

### Later: emails that reach anyone (~$10 a year)

1. Buy a domain at Cloudflare (Domain Registration → Register).
2. Vercel → Settings → Domains → add it; copy the records Vercel shows into
   Cloudflare DNS with the cloud icon grey (DNS only).
3. Resend → Domains → Add → copy its records into Cloudflare (or Auto
   configure) → Verify.
4. In Vercel set `EMAIL_FROM="Labhinge <hello@yourdomain.com>"` and
   `NEXT_PUBLIC_APP_URL=https://yourdomain.com`, then Redeploy and send a
   test email to an address that is not yours.

## Vercel, with Neon for the database (free for a pilot)

1. **Database: Neon.** At neon.com make a project (region US East, near
   Vercel's default). Copy the **pooled** connection string (the host has
   `-pooler` in it). That is `DATABASE_URL`.
2. **Claude key** at console.anthropic.com, with a monthly spend limit there.
3. **Vercel**: vercel.com → Add New → Project → import this repository. Set
   **Root Directory** to `apps/labhinge`. Vercel finds `vercel.json`, which
   builds with `npm run vercel-build` (database migrations, then the build) and
   schedules the daily job.
4. **Environment Variables** (Project → Settings), for Production:

   ```
   DATABASE_URL            the Neon pooled string
   LABHINGE_ENCRYPTION_KEY  run `openssl rand -base64 32` once and keep it
   CRON_SECRET             run `openssl rand -hex 24`; Vercel Cron sends it
   ANTHROPIC_API_KEY       your Claude key
   LABHINGE_OWNER_EMAIL     your own address
   LABHINGE_PILOT_MODE      1
   ```

   The site's address is read from Vercel itself; set `NEXT_PUBLIC_APP_URL`
   only once you add your own domain.
5. **Deploy.** Open the address Vercel gives you, sign up with your own email,
   then Settings → Test the AI connection.

What is different on Vercel, and already handled:

- **Uploads are stored in the database** (`LABHINGE_FILE_STORAGE` defaults to
  `database` there; Vercel has no disk that survives a deploy). Neon's free
  plan holds 0.5 GB in total, so files stop at 300 MB by default
  (`LABHINGE_DB_STORAGE_MB`) and the records keep working.
- **One file is at most 4 MB**, because Vercel refuses request bodies over
  4.5 MB. Setting `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1` (Vercel's beta) raises
  it to 19 MB. Bigger raw data stays where it is and is linked instead.
- **Rate limits live in the database** (table `rate_limits`), because Vercel
  runs many copies of the app at once and counters in memory would give each
  copy its own allowance. Password guessing stays limited however many run.
- **Scheduled jobs run once a day** (`vercel.json`): notification emails that
  nobody prompted and yearly renewal reminders. Notification emails also go
  out after ordinary use of the app.
- **Hobby is for non-commercial use.** Vercel's terms limit the free plan to
  personal or non-commercial projects. Run the free pilot there; before any lab
  pays, move to Vercel Pro (about $20 a month) or to Render below.

## Render: the most cost-effective paid setup, about 15 minutes

1. **Neon** (neon.tech, free): new project, region **AWS US West 2 (Oregon)**.
   Copy the connection string.
2. **Claude key** at console.anthropic.com: add $5-10 of credit and set a
   monthly spend limit of the same amount.
3. **Render** account (a parent or guardian's if a card is needed).
4. Render dashboard → **New → Blueprint** → this repository, branch
   `claude/keen-ritchie-708xat`.
5. Render asks for: the Neon string, the Claude key, the owner email,
   the contact email and the legal name. Press **Apply**.
6. The address it shows (`https://labhinge.onrender.com` or similar) is the
   site. Database tables are created on every start; nothing to run.

Cost: about $7 for the site and $1.25 for the 5 GB disk a month, the
database free on Neon, plus what the AI uses (capped by the daily limit and
your spend limit). Check Render's pricing page for current figures.

What this leaves out, on purpose, until you want it: email (invitations still
work, by a link you pass on; password reset needs email), Google sign-in,
your own domain and Stripe. Each is a few values added under the service's
**Environment** tab later; the sections below say which.


Nothing here depends on GitHub once the site is running. GitHub stores the
source. A host runs it. Those are different jobs, and the site does not need a
Codespace open to stay up.

Labhinge needs three things from wherever it runs:

1. A machine that runs a Node server continuously.
2. A PostgreSQL database.
3. A disk that survives a redeploy, for uploaded files.

Anything providing those works. The rest of this page picks one and walks it.

## Render, which has both

Render runs a real server and sells a disk. Its database is the one part worth
buying elsewhere, for the reason in step 1.

**1. Create the database, on Neon rather than Render.** Render's free Postgres
expires 30 days after creation, and after a 14 day grace period Render deletes
it and everything in it. It also takes no backups. That is a bad place to put a
lab's first month of records.

[Neon](https://neon.com) gives 0.5 GB free with no expiry and no card. Create a
project and copy the connection string, which looks like
`postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require`.

Render's own PostgreSQL is the right answer later, at about $6 a month, once
the data matters enough to want backups on the same platform.

**2. Create the web service.** New, Web Service, connect the repository, then:

| Setting | Value |
|---|---|
| Root directory | `apps/labhinge` |
| Runtime | Docker |
| Dockerfile path | `apps/labhinge/Dockerfile` |

**3. Add a disk.** In the service settings, Disks, Add Disk. Mount path
`/data/uploads`, size 10 GB to begin with. Skip this and every uploaded file is
lost at the next deploy, silently.

A mounted disk carries its ownership from the host, not from the image, and
Labhinge runs as a non-root user so that a bug in a file handler is not a bug
with root's privileges. If the host mounts that disk for root, the server
cannot write to it. It refuses to start rather than serving a site whose
uploads fail the first time a researcher tries one, and the deploy log says
which path it could not write to. The fix is to give that disk to uid 1001, or
to mount it somewhere writable and point `UPLOAD_DIR` at that path instead.

**4. Set the environment variables.** Under Environment:

```
DATABASE_URL        the Neon connection string from step 1
NEXT_PUBLIC_APP_URL https://your-service.onrender.com
```

Add the Stripe values from BILLING.md once you have them, and the optional keys
for AI, email and Google sign-in when you want those features. Each feature
says plainly when its own key is missing rather than pretending to work.

If you use Google sign-in, go back to your OAuth client at
[console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials)
and add the deployed callback as a second authorised redirect URI:

```
https://your-service.onrender.com/api/auth/google/callback
```

Google matches that string exactly, so the localhost one you added while
developing does nothing for the deployed site. Set `NEXT_PUBLIC_APP_URL` to the
same origin: every sign-in redirect is built from it, and a wrong value sends
people to an address that does not resolve.

**5. Deploy.** Migrations run automatically on boot, so there is no separate
database step. The first boot creates every table.

**Do not use Render's free web service while a lab is testing.** It spins down
after 15 minutes of inactivity, and the next visitor waits 30 to 60 seconds
staring at nothing. A researcher who opens your link once, waits a minute, and
closes the tab is a researcher you do not get a second chance with. The $7 tier
removes it.

Railway works the same way: a Postgres plugin, a volume mounted at
`/data/uploads`, and the same variables.

## On your own machine or your own server

```bash
cd apps/labhinge
docker compose up -d
```

That starts Labhinge and a PostgreSQL beside it, applies migrations, and serves
on port 3001. The database and the uploaded files live in named volumes, so
`docker compose down` and back up loses nothing.

Set `POSTGRES_PASSWORD` and `NEXT_PUBLIC_APP_URL` before anyone but you uses it.

## Running it as a free pilot

### See it locally first, in one command

```bash
cd apps/labhinge
npm run pilot
```

That is `npm run dev` with the flag on. Open `http://localhost:3001`, sign up,
and you are looking at exactly what a lab will see. Worth two minutes before you
deploy anything.

### Deploy it with the Blueprint

`render.yaml` at the repository root describes the whole pilot service: the root
directory, the Docker build, the disk mounted where uploads actually go, and the
pilot flag already on.

**Render dashboard, New, Blueprint, pick this repository.** Render reads the
file and asks only for the values that are yours: the database URL, the public
address, and whichever optional keys you want. The three settings people get
wrong by hand are the root directory, the disk mount path and `UPLOAD_DIR`, and
all three are fixed in the file.

If Render rejects the Blueprint for any reason, nothing is lost: the manual
steps above produce the same service, and you add `LABHINGE_PILOT_MODE=1` to the
environment yourself.

### Check it worked, without guessing

```bash
npm run pilot:check https://your-service.onrender.com
```

It looks at the live site the way a visitor would and says in plain words what
is working and what is not: whether the site is up, whether the public address
is set to the right thing, whether pilot mode is actually on, and whether
Google sign-in is configured. When the address is right it prints the exact
line to paste into Google Cloud, and when it is wrong it withholds that line
rather than have you paste the wrong one.

It sends no keys and changes nothing. What it cannot see is anything behind a
login, so it ends by naming the three things you have to check by signing in.

### What the flag changes

Set `LABHINGE_PILOT_MODE` to `1` and the deployment stops being a product for
sale and becomes a pilot. Every workspace gets the Department plan, free, with
no expiry. Nobody is stopped at a seat cap, no trial counts down halfway
through the month you asked them to evaluate, and no page asks anyone to pay.

The billing page becomes four questions instead: would your lab pay for this,
what would it be worth per month, what would stop you, and who decides. Those
answers land on the owner dashboard beside how much each lab actually used the
product, which is the only way to read them. "We would pay sixty dollars" from
a lab that logged in twice is not the same sentence as the same words from a
lab that ran forty experiments.

It is the same code as the paid product, one flag apart, so what a lab tests
is what they would buy. Nothing about the pilot is a mock-up.

The public pages know about it too. The pricing page keeps its prices, because
"would your lab pay for this" cannot be answered without a number attached, but
it says plainly at the top that none of them apply during the pilot. The signup
page says the same thing, which is where a PI decides whether this is going to
ask for a card.

Two things to know:

- Unlike `LABHINGE_DISABLE_PAYWALL`, this works in production, because a pilot
  is a production deployment. It is the one setting that can give the product
  away by accident, so the owner dashboard states loudly when it is on.
- Removing the variable ends the pilot at the next deploy. Workspaces fall back
  to whatever they are actually entitled to, which for a pilot lab is the free
  plan. Nothing is deleted, and everything stays readable.

## Point Stripe at the real address

Once the site has a public URL, run `npm run stripe:setup -- --webhook
https://your-domain.com/api/stripe/webhook` (BILLING.md step 3). Put the values
it prints into the host's environment settings and redeploy.

## Check it before you tell anyone about it

Open `/billing` on the deployed site. If anything about payments is missing it
says so there, and it names the variable rather than making you guess.

Then take one test-mode payment (card 4242 4242 4242 4242), following step 5 of BILLING.md, on the deployed
URL rather than localhost. Only after that has worked end to end should live
keys go anywhere near it.

## What still needs doing before real customers

- **Uploads are on one disk.** Fine for one server. It becomes the thing to fix
  when you want two servers, or want backups independent of the host.
- **A custom domain.** Both hosts do this in a few clicks and issue the
  certificate for you. Update `NEXT_PUBLIC_APP_URL` and the Stripe webhook URL
  when you do, or payment redirects will point at the old address.
- **Database backups.** Neon's free plan keeps a short restore window; its paid
  plans and Render's both keep real backups. Confirm yours before a lab trusts
  the tool with a month of work. A research tool that loses a lab's records has
  no second chance.
