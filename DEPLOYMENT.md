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
(non-pooler) endpoint. Nothing reads Redis yet: `REDIS_URL` is only required by
env validation, so production carries a placeholder value.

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

- **Weekly**, by Vercel Cron: Mondays 06:00 UTC (`crons` in
  `apps/api/vercel.json`), calling `GET /api/v1/tasks/auto-confirm` with
  `Authorization: Bearer $CRON_SECRET`. Without `CRON_SECRET` the endpoint
  rejects every call.
- **Manually**, by an admin: `POST /api/v1/tasks/auto-confirm` with an admin
  access token, or the cron job's Run button in the Vercel dashboard.

Both return `{ found, confirmed, skipped, failed }`. Each order is moved out
of `DELIVERED` with a conditional update inside the transaction, so
overlapping runs cannot release escrow twice. Because the job is weekly, an
order can sit in `DELIVERED` for up to about nine days (two-day window plus
up to a week) unless someone triggers a run.

Do not reintroduce an hourly schedule: each run is a billed function
invocation.

Migrations are not applied on deploy. Run them before deploying a schema change:

```bash
DATABASE_URL="<neon direct url>" pnpm --filter api exec prisma migrate deploy
```

### Docker (Render or any container host)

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
| `REDIS_URL` | yes | Boot fails without it |
| `JWT_SECRET` | yes | Access token signing key |
| `JWT_REFRESH_SECRET` | yes | Must differ from `JWT_SECRET` |
| `JWT_EXPIRES_IN` | no | Default `15m` |
| `JWT_REFRESH_EXPIRES_IN` | no | Default `7d` |
| `CORS_ORIGINS` | yes in prod | Comma-separated browser origins, e.g. `https://steeze.com,https://admin.steeze.com`. localhost is always allowed |
| `PLATFORM_URL` | yes in prod | Base URL used in emailed links |
| `PLATFORM_NAME` | no | Default `Steeze` |
| `PAYSTACK_SECRET_KEY` | for payments | Server-side Paystack key |
| `PAYSTACK_WEBHOOK_SECRET` | for payments | Used to verify webhook signatures |
| `PAYMENT_CALLBACK_URL` | no | Where Paystack returns the customer. Defaults to `${PLATFORM_URL}/payment/callback` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | for email | Without these, email is logged instead of sent |
| `EMAIL_FROM` | no | Default `noreply@steeze.com` |
| `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | for uploads | Without these, `POST /media/upload` returns 503 |
| `FIREBASE_PROJECT_ID` / `_CLIENT_EMAIL` / `_PRIVATE_KEY` | for push | Without these, push delivery is a no-op |
| `GOOGLE_CLIENT_IDS` | for Google sign-in | Comma separated OAuth client ids accepted as ID token audience: the **Web** client of Google Cloud project `steeze-joypinness` (Android uses it too). Empty = `POST /auth/google` answers 503 |
| `CRON_SECRET` | for the weekly job | Bearer token Vercel Cron sends to `/tasks/auto-confirm` |
| `RUN_DB_SEED` | no | Set to `true` to run the seed step on boot |

Optional integrations degrade to no-ops rather than failing at boot, so the API
starts with only the four required variables set.

### Paystack webhook

Point the Paystack dashboard webhook at:

```
https://steeze-api.joypinness.com/api/v1/payments/webhook
```

Signatures are verified against the raw request body. Do not put a proxy in
front that re-serialises JSON, or verification will fail.

### Migrations

Migrations are applied by the entrypoint on every boot, so a deploy that
includes a migration applies it before the server accepts traffic. To run one
by hand:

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

`steeze-admin` has Vercel Deployment Protection enabled, so its URLs answer
`302` to `vercel.com/sso-api` for anyone outside the Vercel team. That is a
project setting under Settings → Deployment Protection, not a build problem.

---

## Landing (Angular SSR)

```bash
pnpm --filter landing build
```

Produces `apps/landing/dist/landing` with a `browser/` bundle, a `server/`
bundle and prerendered HTML for all nine routes. Serve with `server.ts` (Node)
or deploy the directory to a host with Angular SSR support.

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
signed release APK with JDK 21:

```bash
pnpm --filter mobile build
pnpm --filter mobile exec cap sync android
cd apps/mobile/android && ./gradlew assembleRelease
# -> app/build/outputs/apk/release/app-release.apk
```

Release signing reads `apps/mobile/android/keystore.properties` (git-ignored).
The keystore and its properties are kept outside the repo; losing the keystore
means existing installs cannot be updated. Bump `versionCode` in
`android/app/build.gradle` for every release.

Publish to the `steeze-downloads` R2 bucket, both as the stable link and a
versioned copy:

```bash
cf r2 buckets objects upload steeze.apk --bucket-name steeze-downloads   --file app/build/outputs/apk/release/app-release.apk   --content-type application/vnd.android.package-archive
```

The Android web view's origin is `https://localhost`, which must stay in the
API's `CORS_ORIGINS`.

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

`.github/workflows/ci.yml` runs on every push to `main` and every pull request:

- **lint** – `pnpm lint` across the workspace
- **unit** – `pnpm --filter api test`
- **e2e** – API e2e suite against a Postgres service container
- **build** – matrix build of api, admin, mobile and landing

The e2e job runs `prisma migrate deploy` against the service container before
the suite. Adding a migration therefore also exercises it in CI.

---

## Release checklist

1. CI is green on `main`.
2. Any new environment variable is set on the host **before** the deploy that
   reads it.
3. New client origins are added to `CORS_ORIGINS`.
4. `GET /api/v1/health/ready` reports `database: up` after the deploy.
5. Paystack webhook still points at the current API URL.

## Rollback

On Vercel, promote the last known-good deployment (`vercel rollback` or the
dashboard). Render keeps previous images the same way. Prisma migrations are not automatically reversed, so a rollback
across a schema change needs a compensating migration rather than just an
image rollback.
