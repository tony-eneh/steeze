# Implementation Status

Last reviewed: 3 December 2026. Describes the code on `dev`; see "Not live
yet" for what production is still running.

## The order flow, end to end

A customer can browse verified designers' work, order with fabric, size and
add-ons, pay through Paystack into escrow, and confirm or return the order
once delivered. The designer accepts, makes and readies it; Steeze ops move
it through pickup, transit and delivery in the admin app; confirmation (or
the daily auto-confirm) releases the designer's share. Rejected, cancelled
and returned orders are refunded through Paystack, and designers withdraw
their balance to a bank account the bank has confirmed. Both sides rate each
other after confirmation. Every step notifies both parties (in app and email;
push once Firebase is set up).

The API e2e suite walks this path against Postgres: order, pay (simulated),
the designer and courier steps, confirm and escrow release, ratings and
moderation, rejection with a queued refund, payouts, and the return path.

## API (`apps/api`)

- Auth: email and password, Google sign-in, refresh tokens revoked by a
  version bump (password change or reset, sign out everywhere, deactivation,
  deletion), password reset and email verification, change password, account
  deletion that erases personal details and keeps order records.
- Marketplace: designs with fabrics, add-ons and size pricing (drafts visible
  to their designer), verified designers only in public listings, list
  filters and search, Cloudinary uploads with cleanup.
- Orders: server-side pricing (delivery fee from settings; commission on the
  garment only), address snapshots, race-safe status changes, admin
  overrides for either party.
- Money: Paystack checkout, idempotent payment recording with an amount
  check, webhooks verified with the secret key, refunds (queued for an admin
  when Paystack cannot take them), payouts with admin approval or manual
  "mark paid", designer balance and earnings.
- Returns: request within the window, admin approval, courier dispatch, in
  transit, completion with refund and an optional courier fee waiver.
- Admin: dashboard with to-do counts, payments and refunds queue, payouts,
  designer verification with notes, users, settings, rating moderation.
- Public: settings (fees, window) and a contact form that emails support.
- Ops: unhandled errors logged, email sends kept alive on Vercel, daily
  auto-confirm cron, an uptime workflow every 30 minutes.
- Tests: 76 unit tests, 19 e2e tests. CI runs lint, unit, client unit, e2e
  and builds on `dev`, `main` and pull requests.

## Mobile (`apps/mobile`, Android 1.0.5 in code; 1.0.4 published)

Every screen reads the API's real shapes. Sessions refresh silently and
survive restarts. Customers: explore and search designs and designers, design
detail with gallery, checkout, Paystack in an in-app browser with the
`steeze://` return, order detail with cancel, timeline and price breakdown,
returns, ratings, measurements linking (with an emailed code) and editing,
addresses. Designers: dashboard, incoming orders with everything a tailor
needs, a design editor with photos, fabrics, add-ons and sizes, shop profile
and verification status, wallet with bank account and withdrawals. Everyone:
notifications with badges, profile photo, change password, sign out
everywhere, account deletion. 22 unit specs.

## Admin (`apps/admin`)

Silent token refresh; dashboard with commission, gross sales and to-do
cards, a full status chart and "Run auto-confirm"; orders with search,
filters and a detail page with courier steps and overrides; returns by state;
payments and refunds due; payouts; designers (verify or decline with notes,
all designs including drafts); users; ratings with moderation; settings
including the delivery fee. Works on phones. 17 unit specs.

## Landing (`apps/landing`)

Marketing pages with live fees from the API, featured designers, a contact
form, FAQ and app structured data, privacy and terms naming the operator and
processors (lawyer review pending), the pages emails and Paystack link to
(reset password, verify email, payment return, order hand-off), a public
delete-account page, Android App Links, a real 404, and the APK download
with version, size, checksum and an install guide.

## Not live yet

Production still runs `main` at 3eda57d (the Google sign-in release).
Deploying this needs:
the new migration applied to Neon, `dev` merged to `main`, and a 1.0.5 APK
built (JDK 21) and uploaded. See DEPLOYMENT.md's release checklist.

## Not built

- Disputes (the DISPUTED status is never set): needs a policy first.
- Courier integration: pickup, transit and delivery are recorded by hand in
  the admin app.
- Reports beyond the dashboard; per-lifecycle email templates (one generic
  template serves all notifications).
- Mobile: onboarding slides, offline cache, iOS.
- Needs accounts: Sentry, Redis-backed rate limiting, analytics, Firebase
  push, Paystack keys, Cloudinary, the Open Tailor URL.
