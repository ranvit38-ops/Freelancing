import { z } from 'zod';

/**
 * Fail loud and early on misconfiguration rather than at the first request.
 * Optional integrations are validated only when the feature is used, so the
 * app builds and runs with nothing but a database URL.
 */
const schema = z.object({
  DATABASE_URL: z.string().url('DATABASE_URL must be a postgres connection URL'),
  SESSION_COOKIE_NAME: z.string().default('labhinge_session'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** Local disk today; swap the storage adapter for S3/Supabase later. */
  UPLOAD_DIR: z.string().default('.uploads'),
  ANTHROPIC_API_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  NCBI_API_KEY: z.string().optional(),
  LABHINGE_DISABLE_PAYWALL: z.string().optional(),
  LABHINGE_OWNER_UNLOCK: z.string().optional(),
  LABHINGE_OWNER_EMAIL: z.string().optional(),
  // Who the Terms and Privacy statement name, and how to reach them. See lib/legal.
  LABHINGE_ENCRYPTION_KEY: z.string().optional(),
  LABHINGE_LEGAL_NAME: z.string().optional(),
  LABHINGE_CONTACT_EMAIL: z.string().optional(),
  LABHINGE_GOVERNING_LAW: z.string().optional(),
  LABHINGE_COPYRIGHT_AGENT: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_API_KEY: z.string().optional(),
  // Stripe Billing. See server/stripe.ts; test mode unless the key is sk_live_.
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_LAB_MONTHLY: z.string().optional(),
  STRIPE_PRICE_LAB_YEARLY: z.string().optional(),
  STRIPE_PRICE_GROUP_MONTHLY: z.string().optional(),
  STRIPE_PRICE_GROUP_YEARLY: z.string().optional(),
  STRIPE_PRICE_DEPARTMENT_MONTHLY: z.string().optional(),
  STRIPE_PRICE_DEPARTMENT_YEARLY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  NEXT_PUBLIC_APP_URL: z.string().optional(),
  LABHINGE_AI_MODEL: z.string().default('claude-opus-5-5'),
  LABHINGE_LABBOT_MODEL: z.string().default('claude-haiku-5-5'),
  LABHINGE_EPHEMERAL_UPLOADS: z.string().optional(),
});

let cached: z.infer<typeof schema> | null = null;

export function env() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${detail}`);
  }
  cached = parsed.data;
  return cached;
}

/** True when AI features can actually run. Never fake a response without it. */
export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}
