# Coolify Deployment Setup — Galerie der Zeit

Production deployment guide for **Galerie der Zeit** (European vintage & antiques gallery, English / USD default, Vienna / worldwide shipping).

---

## 1. Environment Variables

Configure these in **Coolify → Application → Environment Variables**.

### Required (Core & Security)

| Variable | Example / Notes |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | `postgresql://<user>:<password>@<host>:5432/galerie_der_zeit` |
| `NEXTAUTH_SECRET` | Random 32+ char secret (`npm run db:generate-secret` or `openssl rand -base64 32`) |
| `NEXTAUTH_URL` | `https://zeit.apps.dadakaev.tech` (public origin for auth callbacks) |
| `NEXT_PUBLIC_SITE_URL` | `https://zeit.apps.dadakaev.tech` (canonical URL, metadataBase, JSON-LD, email links; **Build-Time + Runtime**) |
| `NEXT_PUBLIC_DEFAULT_LANGUAGE` | `en` |
| `NEXT_PUBLIC_DEFAULT_CURRENCY` | `USD` |
| `NEXT_PUBLIC_DEFAULT_COUNTRY` | `US` (or `AT`) |
| `NEXT_PUBLIC_VAT_DEFAULT` | `0` (international USD) or `20` (Austria/EU) |
| `CRON_SECRET` | Shared secret for cron endpoints (`openssl rand -hex 32`) |
| `IBAN_ENCRYPTION_KEY` | 32+ char key for encrypting sensitive payout/IBAN fields (`openssl rand -base64 32`) |
| `REFERRAL_CODE_SALT` | 16+ char salt for GDPR-compliant IP/UA pseudonymization |

### Required for Media Uploads (Supabase Storage)

| Variable | Example / Notes |
| --- | --- |
| `SUPABASE_URL` | `https://<project>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase Service Role key (keep secret) |
| `SUPABASE_STORAGE_BUCKET` | `produkte` (default bucket name) |

### Required for Checkout & Transactional Email

| Variable | Example / Notes |
| --- | --- |
| `STRIPE_SECRET_KEY` | `sk_live_...` |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | `pk_live_...` (**Build-Time + Runtime**) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` (Stripe webhook endpoint: `https://zeit.apps.dadakaev.tech/api/webhooks/stripe`) |
| `EMAIL_PROVIDER` | `resend` (recommended) or `brevo` |
| `EMAIL_FROM` | `noreply@galeriederzeit.com` (must be verified in provider DNS) |
| `EMAIL_FROM_NAME` | `Galerie der Zeit` |
| `RESEND_API_KEY` | `re_...` (required when `EMAIL_PROVIDER=resend`) |
| `BREVO_API_KEY` | `xkeysib-...` (required when `EMAIL_PROVIDER=brevo`) |

### Optional Integrations

| Variable | Purpose |
| --- | --- |
| `UPLOAD_DIR` | Filesystem fallback directory (default: `/app/public/uploads`) |
| `REDIS_URL` | Upstash / Redis TCP URL for distributed cache & rate-limiting (falls back to in-memory if unset) |
| `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET` | Enable PayPal checkout |
| `NOWPAYMENTS_API_KEY` | Enable crypto payments via NowPayments |
| `DEEPSEEK_API_KEY` | Enable AI catalog copy & concierge tooling |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Enable Web Push notifications (`npx web-push generate-vapid-keys`) |
| `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENABLED`, `SENTRY_ENABLED` | Error tracking (keep disabled unless privacy-approved; add `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` for build-time source maps) |
| `RATE_LIMIT_HASH_SECRET`, `PRIVACY_EVIDENCE_SECRET` | Dedicated HMAC keys (fall back to `NEXTAUTH_SECRET` if omitted) |
| `EMERGENCY_SHOP_DISABLE` | Set to `true` to immediately switch the site into read-only showcase mode (fail-closed) without redeploying |

---

## 2. 3-Step Launch Checklist

### Step 1 — Run Database Migrations
After PostgreSQL is provisioned and `DATABASE_URL` is configured, open the Coolify container terminal (or run against the target DB) and execute:

```bash
npm run db:migrate
```

Verify schema readiness with:

```bash
npm run db:check
```

### Step 2 — Create the Initial Admin Account
Create the first gallery administrator in the production database:

```bash
npm run db:admin
```

Follow the interactive prompt to set the admin email and password, then sign in at `/admin` and configure gallery settings (address, bank details, and shipping rules).

### Step 3 — Mount the Coolify Persistent Volume
Even with Supabase Storage enabled for product images, a persistent volume is required for legacy assets, non-image files, and filesystem fallbacks so uploads survive container rebuilds.

In **Coolify → Application → Storage → Add Persistent Volume**:
- **Source name:** `galerie-der-zeit-uploads`
- **Destination path:** `/app/public/uploads`

*(Alternative: set `UPLOAD_DIR=/data/uploads` and mount `galerie-der-zeit-uploads` → `/data/uploads`.)*

After deployment, verify the mount while signed in as admin by checking:
- `GET /api/health/uploads` — confirms writable persistent storage.
- Upload a test product image in `/admin` and verify it loads after a container restart.
