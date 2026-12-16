# AmpX Cloud launch checklist

What has to be true before AmpX Cloud takes money. The code side is in this folder; everything below is yours to set up or decide.

## Decide

- [ ] **Price.** Suggested starting point: A$6 a month or A$60 a year for Pro. Set it in Stripe, then copy the labels into `VITE_PRO_PRICE_MONTHLY` / `VITE_PRO_PRICE_YEARLY`.
- [ ] **Free trial or not.** Stripe can add one to the price (no code change).
- [ ] **What Pro is.** Today Pro adds push, webhook and email alerts, advisor tips and 12 months of history. Pro is much stronger once the Home Assistant sync lands (see ../README.md), because hosted users then get device data and automations.

## Business and legal (Australia)

- [ ] ABN, and a business name if you trade under "AmpX".
- [ ] GST: register once turnover reaches A$75,000 a year (or earlier by choice). Turn on `STRIPE_AUTOMATIC_TAX` once Stripe Tax is set up.
- [ ] Terms of service and a privacy policy, reviewed by someone qualified. The app stores energy, price and device data, retailer API keys and email addresses. Host them and set `VITE_TERMS_URL` / `VITE_PRIVACY_URL`.
- [ ] A refund and cancellation policy that meets Australian Consumer Law.
- [ ] A support email shown in the app and on Stripe receipts.
- [ ] Check that "AmpX" is free to use as a trade mark in Australia.

## Stripe

- [ ] Stripe account in test mode first.
- [ ] Product "AmpX Pro" with a monthly price (and a yearly one if offered). Put the price ids in `STRIPE_PRICE_PRO_MONTHLY` / `STRIPE_PRICE_PRO_YEARLY`.
- [ ] Customer portal turned on (Settings → Billing → Customer portal): allow cancelling and updating the card.
- [ ] Webhook endpoint `https://<your app>/api/billing/webhook` with these events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
- [ ] Test the whole loop in test mode: upgrade with card 4242 4242 4242 4242, check the plan page says Pro, cancel in the portal, check it drops back to Free at the period end.
- [ ] Then switch to live keys.

## Hosting

- [ ] New Supabase project `ampx-cloud`; run both migrations in `supabase/migrations/` in order; turn on Realtime for `system_state`, `alerts`, `price_history`.
- [ ] Supabase Auth: set the Site URL and redirect URLs to `APP_URL`; turn on email confirmation; set up a custom SMTP sender so sign-up emails aren't rate limited.
- [ ] Railway service with Root Directory `cloud`; set the variables in `.env.example`; set `APP_URL`.
- [ ] Leave `DEVICE_USER_IDS` empty on the public service.
- [ ] A custom domain with HTTPS.
- [ ] Watch costs: Supabase and Railway both start free or cheap, then charge by usage. The backend polls every user's prices every `POLL_INTERVAL` seconds, so raise it (60 to 300) on the public service.
- [ ] Error monitoring and uptime checks on `/api/health`.
- [ ] Backups: Supabase daily backups need a paid plan.
