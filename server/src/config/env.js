import 'dotenv/config';
import { z } from 'zod';

// Validate environment variables at startup. If something required is
// missing or malformed, the server refuses to boot with a clear message
// instead of crashing later in a confusing place.
const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  // AI triage (Phase 8). Attach your own key locally:
  // AI_PROVIDER=openai|gemini, AI_API_KEY=..., AI_MODEL optional.
  // With provider "none" (or no key) a rule-based fallback runs.
  AI_PROVIDER: z.enum(['none', 'openai', 'gemini']).default('none'),
  AI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().optional(),
  // Set to "none" when frontend and API are on different domains
  // in production (requires HTTPS); "lax" for same-site/local.
  COOKIE_SAME_SITE: z.enum(['lax', 'none', 'strict']).default('lax'),
  // Optional SMTP for password-reset email. Without it, admins share
  // reset links from the Users page instead.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  DATABASE_URL: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(32),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
