import { parseEnv } from 'node:util';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function localEnvironment(root, config, inherited = process.env) {
  const env = { ...inherited };
  // Explicit empty values prevent Next from loading real credentials from .env*.
  const files = ['.env', '.env.local', '.env.development', '.env.development.local', '.env.test', '.env.test.local', '.env.production', '.env.production.local'];
  const template = parseEnv(readFileSync(join(root, '.env.example'), 'utf8'));
  const keys = new Set(Object.keys(template));
  for (const file of files) {
    if (existsSync(join(root, file))) {
      Object.keys(parseEnv(readFileSync(join(root, file), 'utf8'))).forEach(key => keys.add(key));
    }
  }
  for (const key of Object.keys(env)) {
    if (/^(AUTH_|NEXTAUTH_|NEXT_PUBLIC_|SUPABASE_|SENTRY_|STRIPE_|PAYPAL_|BREVO_|RESEND_|TELEGRAM_|TG_|REDIS_|UPSTASH_|VAPID_|N8N_|DEEPSEEK_|OPENAI_|DATABASE_|TEST_DATABASE_|PII_|CRON_|UPLOAD_|LOCAL_PREVIEW|NODE_OPTIONS|__NEXT_PROCESSED_ENV)/.test(key)) keys.add(key);
  }
  for (const key of keys) env[key] = '';
  return {
    ...env,
    NODE_ENV: 'development',
    LOCAL_PREVIEW: '1',
    LOCAL_PREVIEW_BOT_TOKEN: config.botToken,
    DATABASE_URL: config.databaseUrl,
    TEST_DATABASE_URL: '',
    AUTH_SECRET: config.authSecret,
    NEXTAUTH_SECRET: config.authSecret,
    AUTH_TRUST_HOST: 'true',
    NEXTAUTH_URL: 'http://localhost:3010',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3010',
    NEXT_PUBLIC_APP_URL: 'http://localhost:3010',
    NEXT_PUBLIC_DEFAULT_LANGUAGE: 'ru',
    UPLOAD_DIR: join(root, '.local-preview', 'uploads'),
    NEXT_PUBLIC_UPLOAD_URL: '/api/uploads',
    NEXT_TELEMETRY_DISABLED: '1',
    NODE_OPTIONS: `--require "${join(root, 'scripts', 'local-preview', 'network-guard.cjs').replaceAll('\\', '/')}"`,
  };
}
