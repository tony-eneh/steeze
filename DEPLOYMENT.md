# Deployment

How each Steeze app is built and shipped, and what has to be true in the
environment for it to work.

## What runs where

| App | Path | Host | URL |
|-----|------|------|-----|
| API (NestJS) | `apps/api` | Vercel (project `steeze-api`, one function) | https://steeze-api.joypinness.com (also https://steeze-api-nine.vercel.app) |
| Landing (Angular SSR) | `apps/landing` | Vercel (`steeze-landing`) | https://steeze.joypinness.com |
| Admin (Angular SPA) | `apps/admin` | Vercel (`steeze-admin`) | https://steeze-admin.joypinness.com |
| Mobile (Ionic) | `apps/mobile` | Android APK on Cloudflare R2 (`steeze-downloads`) | https://pub-cb940773e9c2482fa14ae30a0963b3d0.r2.dev/steeze.apk |

Postgres is Neon (project `steeze`, id `snowy-tree-50453806`, aws-us-east-1).
The API connects through the pooled endpoint; run migrations against the direct
(non-pooler) endpoint. Nothing reads Redis yet, so `REDIS_URL` is optional
(production still carries an old placeholder, which is harmless).

Neon keeps a point-in-time history of the database (the retention window is
set per project in the Neon console). To recover from bad data, create a
branch from a timestamp before the problem in the Neon console (Branches,
Create branch, "from a point in time"), check it, then either point
`DATABASE_URL` at it or restore the main branch from it. Test this once
before you need it.

---

## API

### Vercel (current)

`steeze-api` is a Vercel project in the `tonyenehs-projects` scope with Root
Directory `apps/api` and framework preset Other. `apps/api/vercel.json`:

- installs with `--prod=false` so `prisma` and `@nestjs/cli` are present even if
  `NODE_ENV=production` is set at build time
- runs `prisma generate` and `nest build`
- serves everything through `apps/api/api/index.js`, which boots the compiled
  app from `dist/src/app.factory.js` once per function instance

`src/app.factory.ts` holds all app setup, shared by `main.ts` (long-running
server) and the Vercel function. Vercel's NestJS preset is deliberately not
used: it re-type-checks `src/main.ts` itself and, under pnpm, resolves the
Express types differently and fails.

Deploy from the **repo root** (so the workspace and lockfile are uploaded):

```bash
vercel deploy --prod --scope tonyenehs-projects
```


The project is connected to `tony-eneh/steeze`, so pushes to `main` deploy it.

#### Auto-confirm job

Nothing runs on a timer inside the app. Auto-confirming delivered orders past
their window (and releasing escrow) runs only when triggered:

- **Daily**, by Vercel Cron: 06:00 UTC (`crons` in `apps/api/vercel.json`),
  calling `GET /api/v1/tasks/auto-confirm` with
  `Authorization: Bearer $CRON_SECRET`. Without `CRON_SECRET` the endpoint
  rejects every call.
- **Manually**, by an admin: the "Run auto-confirm" button in the admin app
  (`POST /api/v1/tasks/auto-confirm`), or the cron job's Run button in the
  Vercel dashboard.

Both return `{ found, confirmed, skipped, failed }`. An order is due once its
`autoConfirmDeadline` (set on delivery from `auto_confirm_days`) has passed.
Each order is moved out of `DELIVERED` with a conditional update inside the
transaction, so overlapping runs cannot release escrow twice. With a daily
run, an order waits at most about a day past its window.

Do not move to an hourly schedule: each run is a billed function invocation.

Migrations are **not** applied on a Vercel deploy. Run them against the Neon
direct endpoint before deploying code that needs them (every migration so far
is additive, so the running API keeps working with the new schema):

```bash
DATABASE_URL="<neon direct url>" pnpm --filter api exec prisma migrate deploy
```

### Docker (Render or any other container host, not in use)

Kept as an alternative to Vercel; nothing runs on it today.

#### Build and start

The image is built from `apps/api/Dockerfile` with the **repo root** as the
Docker context, because the build needs `pnpm-workspace.yaml` and the root
lockfile.

The container's `CMD` runs `apps/api/docker-entrypoint.sh`, which applies
pending Prisma migrations and then starts the server. Nothing else should be
put in the platform's start-command field: Render passes that value through
without stripping quotes, so a quoted inline shell command is exec'd as a
single binary name and the container exits 127. **Leave the Render start
command empty** so the image's `CMD` is used.

#### Health checks

- `GET /api/v1/health` – liveness, no dependencies touched.
- `GET /api/v1/health/ready` – readiness, includes a database round trip.

Set the Render health check path to `/api/v1/health`.

### Required environment variables

| Variable | Required | Notes |
|----------|----------|-------|
| `DATABASE_URL` | yes | Postgres connection string |
| `REDIS_URL` | no | Nothing reads it yet |
| `JWT_SECRET` | yes | Access token signing key |
| `JWT_REFRESH_SECRET` | yes | Must differ from `JWT_SECRET` |
| `JWT_EXPIRES_IN` | no | Default `15m` |
| `JWT_REFRESH_EXPIRES_IN` | no | Default `7d` |
| `CORS_ORIGINS` | yes in prod | Comma-separated browser origins: `https://steeze.joypinness.com,https://steeze-admin.joypinness.com,https://localhost` (the last is the Android web view). localhost is always allowed |
| `PLATFORM_URL` | no | The website, home of emailed links (reset, verify, orders) and the payment return page. Default `https://steeze.joypinness.com` |
| `PLATFORM_NAME` | no | Default `Steeze` |
| `PAYSTACK_SECRET_KEY` | for payments | Server-side key. Also verifies webhook signatures. Without it, paying answers 503, refunds wait in the admin queue and payouts are disabled |
| `PAYSTACK_WEBHOOK_SECRET` | no | No longer read (Paystack signs with the secret key) |
| `PAYMENT_CALLBACK_URL` | no | Where Paystack returns the customer. Defaults to `${PLATFORM_URL}/payment/callback` |
| `RESEND_API_KEY` | for email | Sends through Resend's SMTP relay. Without it (and no `SMTP_*`), email is logged instead of sent |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | no | Use another SMTP provider instead of Resend |
| `EMAIL_FROM` | no | Default `Steeze <no-reply@mail.joypinness.com>` |
| `EMAIL_REPLY_TO` | no | Default `support@joypinness.com` |
| `SUPPORT_EMAIL` | no | Where contact form messages go. Defaults to `EMAIL_REPLY_TO` |
| `OPEN_TAILOR_API_URL` | for measurements | Base URL of the Open Tailor API. Default `http://localhost:3000`, so measurements fail in production until it is set |
| `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | for uploads | Without these, `POST /media/upload` returns 503 |
| `FIREBASE_PROJECT_ID` / `_CLIENT_EMAIL` / `_PRIVATE_KEY` | for push | Without these, push delivery is a no-op |
| `GOOGLE_CLIENT_IDS` | for Google sign-in | Comma separated OAuth client ids accepted as ID token audience: the **Web** client of Google Cloud project `steeze-joypinness` (Android uses it too). Empty = `POST /auth/google` answers 503 |
| `CRON_SECRET` | for the daily job | Bearer token Vercel Cron sends to `/tasks/auto-confirm` |
| `POSTHOG_KEY` | for analytics | PostHog project key (the public `phc_` key of the shared Joypinness project). Sends `escrow_paid` and `order_released` server-side. Unset (and always under `NODE_ENV=test`), nothing is sent |
| `POSTHOG_HOST` | no | Default `https://us.i.posthog.com` |
| `RUN_DB_SEED` | no | Docker only: `true` runs `prisma/seed-admin.js` on boot |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | for the admin seed | `seed-admin.js` creates the admin from these (password 12+ characters). An existing admin keeps their password unless `ADMIN_RESET_PASSWORD=true` |

Optional integrations degrade to no-ops rather than failing at boot, so the API
starts with only the four required variables set.

### Paystack webhook

Point the Paystack dashboard webhook at:

```
https://steeze-api.joypinness.com/api/v1/payments/webhook
```

Signatures (`x-paystack-signature`, HMAC-SHA512 of the raw body keyed with
`PAYSTACK_SECRET_KEY`) are verified against the raw request body. Do not put a
proxy in front that re-serialises JSON, or verification will fail.

Events handled: `charge.success` (records the payment once, only for the
exact amount), `refund.failed` (puts the payment back in the admin refunds
queue), `transfer.success`, `transfer.failed` and `transfer.reversed`
(settle designer withdrawals).

For payouts, in the Paystack dashboard: complete business verification so
transfers are enabled, keep the balance funded, and turn off "OTP for
transfers" (Settings, Preferences), or approving a withdrawal stops at an OTP
the API cannot enter. Withdrawals can also be paid by hand and recorded with
"Mark paid" in the admin app.

### Migrations

On Vercel, nothing applies migrations: run `prisma migrate deploy` against the
Neon direct endpoint before deploying (see above). On Docker, the entrypoint
applies them on every boot. To run them by hand:

```bash
pnpm --filter api exec prisma migrate deploy
```

---

## Vercel projects (landing and admin)

Both are Vercel projects in the `tonyenehs-projects` scope, auto-deploying from
`main`:

| Project | Root Directory | Build command | Output |
|---------|----------------|---------------|--------|
| `steeze-landing` | `apps/landing` | `npx ng build --configuration production` | `dist/landing/browser` |
| `steeze-admin` | `apps/admin` | `npx ng build --configuration production` | `dist/admin/browser` |

**Pin the package manager.** Vercel resolves each project's Root Directory as
the project root when detecting a package manager. Because that directory has
no `pnpm-lock.yaml`, detection falls back to pnpm 6.35.1, which the root
`engines.pnpm` field (`>=9.0.0`) rejects, and every deploy dies at install in
about three seconds. Both projects therefore set:

```
ENABLE_EXPERIMENTAL_COREPACK=1
```

which makes Corepack honour `packageManager: "pnpm@9.15.9"` from the root
`package.json`. Do not add per-app `package-lock.json` files: an npm lockfile
inside the pnpm workspace reintroduces the same ambiguity.

**Analytics (PostHog).** Landing and admin send to the shared Joypinness
PostHog project through a same-origin `/ingest` proxy (`vercel.json` in each
app). The public project key sits in each app's `environment.prod.ts`, and
analytics only starts on the production host (`posthogHosts`), so previews and
local builds send nothing. The mobile app sends straight to
`https://us.i.posthog.com`, and only from the native app. The API sends
`escrow_paid` and `order_released` when `POSTHOG_KEY` is set (see the
environment table). Every event carries `site: steeze.joypinness.com` and a
`surface` of `landing`, `admin`, `mobile` or `api`.

`steeze-admin` is publicly reachable on its custom domain (Deployment
Protection is off for it); the app itself requires an ADMIN login and its
`index.html` asks search engines not to index it.

---

## Landing (Angular SSR)

```bash
pnpm --filter landing build
```

Produces `apps/landing/dist/landing` with a `browser/` bundle, a `server/`
bundle and prerendered HTML for every route. Vercel serves the `browser/`
directory as static files; `server.ts` is only for running SSR locally.

`apps/landing/vercel.json` sets the routing, using Vercel's `routes` format
because only it can set a status code:

1. real files first (prerendered pages are `<route>/index.html`),
2. `/orders/<id>` goes to the prerendered `/orders` page (the link in order
   emails; it hands over to the app),
3. everything else gets `/404/index.html` with status **404**. Without this,
   Vercel's built-in fallback serves the home page with a 200 for any path.

After a deploy that changes routing, check `/nonexistent` answers 404 and
`/about`, `/orders/<uuid>` and `/.well-known/assetlinks.json` answer 200.

Pages the API and the app depend on (keep their paths stable):

| Path | Used by |
|------|---------|
| `/reset-password?token=` | password reset emails |
| `/verify-email?token=` | email verification emails |
| `/payment/callback?reference=` | Paystack's return URL; opens `steeze://payment?...` in the app |
| `/orders/<id>` | order notification emails; opens `steeze://orders/<id>` |
| `/delete-account` | the account deletion URL a Play Store listing needs |
| `/.well-known/assetlinks.json` | Android App Links for `com.steeze.app` (release key SHA-256) |

The download buttons, version line, install guide checksum and structured
data all read `src/app/core/app-release.ts`. Update that one file whenever a
new APK is uploaded.

Commission, fees and the return window are prerendered with today's values
and refreshed in the browser from `GET /settings/public`, so changing them in
the admin app updates the site without a rebuild. The contact form posts to
`POST /contact`, which emails the support inbox.

`apps/landing/src/environments/environment.prod.ts` carries the production API
URL and the canonical site URL used for SEO tags. Both are swapped in by the
`production` build configuration; a build without that configuration ships
localhost URLs.

`robots.txt` and `sitemap.xml` are emitted at the site root. Update the
sitemap when routes are added.

---

## Admin (Angular SPA)

```bash
pnpm --filter admin build
```

Deploy `apps/admin/dist/admin/browser` as a static site with SPA rewrites (all
paths to `index.html`). The API URL comes from
`apps/admin/src/environments/environment.prod.ts`.

Whatever origin it lands on must be in the API's `CORS_ORIGINS`.

---

## Mobile (Ionic)

```bash
pnpm --filter mobile build
```

Produces a web build in `apps/mobile/dist/mobile/browser`. The Android project
lives in `apps/mobile/android` (Capacitor 8, app id `com.steeze.app`). Build a
signed release APK with **JDK 21** (Capacitor 8 compiles for Java 21; JDK 17
is too old and Gradle 8.14 does not run on JDK 25, so point `JAVA_HOME` at a
21 install):

```bash
pnpm --filter mobile build
pnpm --filter mobile exec cap sync android
cd apps/mobile/android && ./gradlew assembleRelease
# -> app/build/outputs/apk/release/app-release.apk
```

Release signing reads `apps/mobile/android/keystore.properties` (git-ignored).
The keystore and its properties are kept outside the repo; losing the keystore
means existing installs cannot be updated. Bump `versionCode` and
`versionName` in `android/app/build.gradle` (and `version` in
`apps/mobile/package.json`, which the Profile tab shows) for every release.

Publish to the `steeze-downloads` R2 bucket, both as the stable link and a
versioned copy:

```bash
cf r2 buckets objects upload steeze.apk --bucket-name steeze-downloads   --file app/build/outputs/apk/release/app-release.apk   --content-type application/vnd.android.package-archive
```

After uploading, update `apps/landing/src/app/core/app-release.ts` (version,
size in bytes, date, SHA-256 of the APK) and deploy the landing site, so the
download buttons and the published checksum match the file.

The Android web view's origin is `https://localhost`, which must stay in the
API's `CORS_ORIGINS`.

Deep links use the custom scheme `steeze://` (intent filter in
`AndroidManifest.xml`):

- `steeze://payment?reference=<ref>`: Paystack checkout opens in an in-app
  browser (`@capacitor/browser`); Paystack returns the customer to the
  website's `/payment/callback`, which opens this link. The app closes the
  browser and verifies the payment (also when the customer closes the tab,
  and at cold start).
- `steeze://orders/<id>`: opens an order (the designer or customer view,
  by role). Order emails link to the website's `/orders/<id>`, which offers
  it.

Import Ionic components from `@ionic/angular/standalone` only, never
`IonicModule` from `@ionic/angular`. Under Angular's esbuild builder the lazy
`IonicModule` build never bundles Ionic's web components, so every page stays
invisible and the app opens to a blank screen (releases up to 1.0.2 shipped
like this). `IonicModule` also re-exported `CommonModule`, so a page that uses
`*ngIf`, `*ngFor` or a pipe must import it itself. `@capacitor/app` is what
gives Ionic the Android back button; without it, back closes the app.

Before uploading, install the release APK on an emulator or phone and sign in
(a wrong password should show "Invalid credentials"): a web build that
compiles can still render nothing on a device.

Google sign-in uses the OAuth clients in Google Cloud project
`steeze-joypinness` (owner joypinnesstech@gmail.com, consent screen in
production). The Web client id is `googleWebClientId` in the mobile
environments and `GOOGLE_CLIENT_IDS` on the API. Android clients register
`com.steeze.app` with the SHA-1 of the release key
(`37:01:69:6E:CC:E1:5E:42:97:57:07:7E:06:47:07:F0:EE:4D:38:BB`) and of the
local debug key; a new signing key (e.g. Play App Signing) needs its own
Android client or sign-in fails with `[28444] Developer console is not set up
correctly`. For browser testing, `http://localhost:8100` is an authorised
origin and `http://localhost:8100/auth/login` the redirect URI.

Push notifications need the Firebase config files (`google-services.json`,
`GoogleService-Info.plist`) added to the native projects, matched by the
`FIREBASE_*` variables on the API, and then `pushEnabled: true` in
`environment.prod.ts`. Registering with FCM without `google-services.json`
crashes the Android app, which is why the flag ships off. On web, push
registration is a no-op.

---

## CI

`.github/workflows/ci.yml` runs on every push to `dev` and `main` and every
pull request:

- **lint** – `pnpm lint` across the workspace (no autofix; `lint:fix` in
  `apps/api` fixes locally)
- **unit** – `pnpm --filter api test`
- **client-tests** – admin and mobile Karma specs in headless Chrome
- **e2e** – API e2e suite against a Postgres service container
- **build** – matrix build of api, admin, mobile and landing

The e2e job runs `prisma migrate deploy` against the service container before
the suite. Adding a migration therefore also exercises it in CI.

`.github/workflows/uptime.yml` checks the live API (with its database), the
website, the admin and the APK download every 30 minutes. A failed run emails
whoever last edited that workflow's schedule.

---

## Release checklist

1. CI is green on `dev` and `main`.
2. New migrations are applied to Neon (`prisma migrate deploy`, direct
   endpoint) **before** the API deploy that needs them.
3. Any new environment variable is set on the host **before** the deploy that
   reads it.
4. New client origins are added to `CORS_ORIGINS`.
5. `GET /api/v1/health/ready` reports `database: up` after the deploy (the
   Uptime workflow checks this every 30 minutes).
6. Paystack webhook still points at the current API URL.

## Rollback

On Vercel, promote the last known-good deployment (`vercel rollback` or the
dashboard). Render keeps previous images the same way. Prisma migrations are not automatically reversed, so a rollback
across a schema change needs a compensating migration rather than just an
image rollback.
