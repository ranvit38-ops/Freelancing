-- Payments move from PayPal to Stripe. The PayPal column is kept, unused, so
-- nothing recorded is lost; a lab's Stripe customer and subscription are new.
ALTER TABLE workspace_subscriptions ADD COLUMN IF NOT EXISTS stripe_customer_id text;
ALTER TABLE workspace_subscriptions ADD COLUMN IF NOT EXISTS stripe_subscription_id text;
CREATE INDEX IF NOT EXISTS workspace_subscriptions_stripe_sub_idx ON workspace_subscriptions (stripe_subscription_id);
