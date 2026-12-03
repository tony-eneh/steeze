# Steeze admin

The operations console for Steeze: verify designers, move orders through
courier pickup and delivery, handle returns, send refunds, approve designer
payouts and tune platform fees. Angular 17 (standalone components) with
Angular Material, styled to `brand/BRAND.md`.

Live at <https://steeze-admin.joypinness.com>. Only ADMIN accounts can sign in.

## Run it

From the repo root:

```bash
pnpm install
pnpm --filter admin dev        # http://localhost:4200
```

The dev build talks to the API at `http://localhost:3001/api/v1`
(`src/environments/environment.ts`); start `apps/api` first. Sign in with an
admin account from your local database.

## Build

```bash
pnpm --filter admin build      # production build into dist/admin/browser
```

The production build swaps in `src/environments/environment.prod.ts`, which
points at `https://steeze-api.joypinness.com/api/v1`.

## Tests

```bash
pnpm --filter admin run test --watch=false --browsers=ChromeHeadless
```

Karma needs Chrome or Chromium installed (set `CHROME_BIN` if it is not found).

## Deploy

Vercel project `steeze-admin` (root directory `apps/admin`) builds with
`npx ng build --configuration production` and serves `dist/admin/browser` as a
static single-page app; it deploys from `main`. See `DEPLOYMENT.md` at the repo
root. The admin origin must be listed in the API's `CORS_ORIGINS`.

## Layout

- `src/app/core`: API client (`api.service.ts` knows the two list envelopes),
  admin endpoints, auth with token refresh, route guard.
- `src/app/features`: one folder per page (dashboard, orders and order detail,
  returns, payments, payouts, designers, users and user detail, ratings,
  settings, login).
- `src/app/shared`: layout, status pills, confirm dialog, enum labels and
  money formatting used across pages.
- Shared page styles live in `src/styles.scss`; keep component styles small
  (the build fails over 4 kB per component).
