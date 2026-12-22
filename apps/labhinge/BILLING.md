# Billing with Stripe

Labhinge charges per lab, monthly or yearly, through **Stripe**. People pay on
Stripe's own checkout page; card details never reach Labhinge. Stripe charges
each period, retries failed payments, emails receipts, and gives every lab a
**Customer Portal** to change card, download invoices or switch plan. Labhinge
only reads what Stripe says.

While you are running a free pilot, leave `LABHINGE_PILOT_MODE=1` set: every lab
gets the top plan free and the billing page asks the pilot questions instead.
None of the steps below are needed until you charge.

## Before you start

- **Who owns the Stripe account.** Stripe lets you open an account from 13, but
  a parent or legal guardian has to be the account's owner before it can take
  money or pay out. Open it in their name, or a company's.
- **Where it runs.** Vercel's free (Hobby) plan is for non-commercial use only.
  A free pilot is fine there; once labs pay, move the project to Vercel Pro or
  host on Render (DEPLOY.md).

## Set it up (about 15 minutes)

1. **Make the account** at dashboard.stripe.com. Stay in **Test mode** (the
   toggle at the top) until a test subscription has worked end to end.
2. **Copy the secret key**: Developers → API keys → Secret key (`sk_test_…`).
3. **Run the setup script** from `apps/labhinge`, with your site's address:

   ```bash
   STRIPE_SECRET_KEY=sk_test_... npm run stripe:setup -- --webhook https://YOUR-SITE/api/stripe/webhook
   ```

   It creates the Labhinge product, the six prices at the Pricing page's
   amounts, the Customer Portal settings (change card, invoices, switch plan,
   cancel at the period end) and the webhook, then prints:

   ```
   STRIPE_PRICE_LAB_MONTHLY=price_...
   STRIPE_PRICE_LAB_YEARLY=price_...
   ... (six in all)
   STRIPE_WEBHOOK_SECRET=whsec_...
   ```

4. **Paste them into your host**, with `STRIPE_SECRET_KEY`. On Vercel: Project →
   Settings → Environment Variables. Never paste keys into a chat.
5. **Redeploy**, turn pilot mode off (`LABHINGE_PILOT_MODE` empty), and subscribe
   from the Billing page with test card **4242 4242 4242 4242** (any future
   date, any CVC). The plan should show within seconds.
6. **Going live**: switch the dashboard to live mode, take the live key
   (`sk_live_…`), run step 3 again with it, replace the values in your host, and
   redeploy. Labhinge shows a "test mode" notice on Billing until the key is live.

## How it behaves

- **Subscribing** opens Stripe Checkout. The lab's id is attached to the
  subscription by the server, so a subscription only ever counts for the lab
  that paid. Unknown prices count as no plan at all.
- **Every period must be paid for.** If a renewal fails, Stripe retries it; the
  plan keeps running for 3 days after it was due (`PAYMENT_GRACE_DAYS` in
  `src/lib/plans.ts`), then the lab becomes read-only. Nothing is deleted, and
  paying turns it straight back on. Before stopping a plan, Labhinge asks Stripe
  directly, so a lost webhook never cuts off a lab that paid.
- **Changing plan** while subscribed goes through the Customer Portal, which
  confirms the new price and credits the unused part of the current period.
- **Cancelling** (Billing → Cancel plan, or the portal) stops renewal; the plan
  runs to the end of the period already paid for. Choosing a plan again before
  then resumes the same subscription instead of starting a second one, so
  nobody is charged twice for the same weeks.
- **Webhooks** are checked against `STRIPE_WEBHOOK_SECRET`, each event is
  handled once, and the subscription is always re-read from Stripe rather than
  trusted from the event. "Refresh from Stripe" on Billing re-reads it by hand.
- **Emails**: Labhinge sends the renewal terms when a plan starts or changes,
  a confirmation on cancelling, and a reminder about a month before a yearly
  plan renews. Stripe sends receipts.

## Fees

Stripe has no monthly fee; it takes a percentage of each payment plus a fixed
amount (check stripe.com/pricing for the current US rate). On a $49 payment
that is roughly $1.70.

## Testing

`npm run e2e:billing` drives all of the above against a stand-in Stripe
(`e2e/fakes.mjs`, port 4558), including forged webhooks, a tampered checkout
form, another lab's paid checkout, a month that goes unpaid, cancelling,
resuming and subscribing again. CI runs it on every push.
