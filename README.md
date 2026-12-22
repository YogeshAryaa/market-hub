# MarketingHub

Consent-first email marketing for freelancers and small teams: contacts, campaigns, AI-assisted variations, queue-based sending, follow-ups, unsubscribe handling and analytics.
**Node.js + Express + MongoDB backend, React + Vite + Tailwind frontend.**

## What is included in this release

| Area | Status |
|---|---|
| Auth (register, login, forgot/reset password, profile, change password, data export, account deletion) | Done |
| Contacts: CRUD, search/filters, lists, tags, CSV/Excel import with column mapping + validation + duplicate detection, CSV/Excel export | Done |
| Per-channel consent records, suppression list, global unsubscribe (link + RFC 8058 one-click) | Done |
| SMTP integration (Gmail App Password, Outlook, Brevo, any SMTP), encrypted credentials, verify, test email | Done |
| Email campaigns: rich-text editor, variables with fallbacks, preview, content check, AI variations (round-robin A/B), scheduling, rate limit, pause/resume/cancel/duplicate, per-recipient status | Done |
| Queue: BullMQ + Redis **or** built-in in-process queue, retries with exponential backoff, idempotent sends, crash recovery, daily limits | Done |
| Follow-ups (auto or approval-based, stop on reply/unsubscribe) | Done (replies are marked manually) |
| AI assistant (Ollama or any OpenAI-compatible API, optional) | Done |
| Dashboard + analytics, real-time updates (Socket.IO), dark mode, responsive UI | Done |
| Signed webhook for delivery / bounce / complaint events | Done (generic) |
| Swagger docs at `/api/docs`, health check at `/health`, graceful shutdown | Done |
| **WhatsApp, Instagram, LinkedIn** | **Not implemented.** They need Meta/LinkedIn approvals and credentials. The UI says so; nothing is faked. The AI assistant can draft messages for those channels to copy manually. |
| Unified inbox (IMAP): replies, bounces and auto-replies in one place, reply from the app, automatic reply detection that stops follow-ups | Done (needs IMAP enabled on your mailbox) |
| Campaign templates (save, reuse, starter examples) | Done |
| Contact engagement score (Hot / Warm / Cold; transparent formula) | Done |
| Open and click tracking (per campaign, off by default, signed links) | Done (opens are estimates) |
| Deliverability protection: domain check (SPF/DKIM/DMARC), warm-up ramp, auto-pause when bounce rate > 5%, daily caps, throttling, unsubscribe + suppression | Done |

## Quick start (local)

Requirements: Node 18.18+ and a MongoDB (local, or free Atlas cluster).

```bash
npm run setup                 # installs backend + frontend (+ root dev tool)
# backend/.env is pre-filled with freshly generated random secrets; just set MONGODB_URI in it
# (default mongodb://127.0.0.1:27017/marketinghub). Generate your own secrets for production: openssl rand -hex 32
npm install                   # root: installs "concurrently"
npm run dev                   # API :5000, web :5173
```
Open http://localhost:5173, register, then:
1. **Settings** → add your business postal address (required before sending).
2. **Integrations** → connect an SMTP account (Gmail: App Password, host `smtp.gmail.com`, port 465, SSL).
3. **Contacts** → import a CSV/Excel file and tick the consent confirmation (or record consent per contact).
4. **Campaigns** → New campaign → send a test → start.

Without Redis the app uses an in-process queue. To use BullMQ set `REDIS_URL` (local Redis, Upstash, Redis Cloud free plan…).
Without AI configured everything else still works. For Ollama: `ollama serve` then `ollama pull llama3.2`.
Password-reset links are printed in the server log unless `SYSTEM_SMTP_*` is set.

Run tests: `npm test` (unit + API tests that need no database).

## Configuration

See `backend/.env.example` (every variable is documented). Never commit `.env`. Rotate `JWT_SECRET` and `ENCRYPTION_KEY` for production; changing `ENCRYPTION_KEY` invalidates stored SMTP passwords (users reconnect).

## Reply detection, inbox, tracking and "unique emails"

* **Reply detection / Inbox:** Integrations → *Detect replies* on your sending account (Gmail: `imap.gmail.com`, port 993, same App Password; IMAP must be enabled in Gmail settings). Every 2 minutes the app reads new mail, matches replies to campaigns (by `In-Reply-To`, falling back to the sender address), stops follow-ups, records bounce notices (and suppresses those addresses), separates auto-replies (they do **not** count as replies) and treats a reply of just "unsubscribe"/"stop" as an unsubscribe. It never deletes or alters your mail.
* **Tracking:** per campaign, off by default. Opens use a 1x1 image (estimates only: Apple Mail privacy and scanners preload images). Clicks go through `PUBLIC_URL/api/v1/public/c/…` and redirect only to the exact URL signed into the email. Tracking is personal data under GDPR/UK rules: disclose it in your privacy notice. `PUBLIC_URL` must be reachable from the internet.
* **Scoring:** reply +40, click +10 (max 3), open +3 (max 5), bounce −50, unsubscribed → "do not contact".
* **Every recipient gets a personalised email** (name, company, industry, location, fallbacks) and you can create up to 12 genuine wording variations that are rotated and compared. This app deliberately does **not** randomise text, hide content or otherwise try to trick spam filters. Filters judge authentication, complaint and bounce rates, engagement and sending patterns, so the protections are: authenticated own-domain sending (use *Check domain*), consent-only lists, suppression, warm-up (starts at 20/day and grows ×1.4/day up to your cap), throttling, bounce-rate auto-pause, plain-text part, one-click unsubscribe and a content check. Nothing guarantees inbox placement.
* IMAP, tracking redirects and warm-up logic are covered by unit tests of their pure logic; the live IMAP connection could not be exercised without a real mailbox. Gmail may rewrite the Message-ID of outgoing mail; the sender-address fallback covers that.

## Deliverability and compliance (read this)

* Nothing here promises inbox placement and nothing tries to evade spam filters.
* Send from your own domain and publish **SPF**, **DKIM** (from your mail provider) and a **DMARC** record, e.g. `_dmarc  TXT  "v=DMARC1; p=none; rua=mailto:you@yourdomain.com"` to start monitoring. Check with mail-tester.com or Google Postmaster Tools.
* Only contacts with `granted` email consent can be emailed. Unsubscribes and bounces go on the suppression list automatically and are re-checked right before every send.
* Every email gets your postal address and an unsubscribe link plus `List-Unsubscribe` headers.
* Gmail/free SMTP is not meant for unrestricted bulk mail (Gmail ~500/day). Set the daily limit per account conservatively.
* "Sent" means your SMTP server accepted the message. "Delivered", open and click data are not available over plain SMTP. Delivered/bounce data appear only if you feed provider events to the webhook below. Opens are intentionally not tracked.
* SMTP rejections (5xx recipient errors) are recorded as bounces; asynchronous bounces arrive as emails to your mailbox, not to the app.

### Webhook (optional)
`POST /api/v1/webhooks/email` with header `X-Webhook-Signature` = hex HMAC-SHA256 of the raw body using `WEBHOOK_SECRET`:
`{"events":[{"id":"unique","providerMessageId":"<id>","type":"delivered|bounce|complaint","reason":"…"}]}`

## Free-first deployment

| Part | Option | Limits to know |
|---|---|---|
| Frontend | Cloudflare Pages (build `npm run build` in `frontend`, output `dist`, env `VITE_API_URL`, `VITE_SOCKET_URL`) | `_redirects` file included for SPA routing |
| Backend | Any Node host (Render, Railway, Fly, a VPS, Cloud Run) | Free tiers sleep when idle: scheduled sends and follow-ups only run while the process is awake. Use a small always-on VPS or keep-alive for reliability |
| Database | MongoDB Atlas M0 | 512 MB, shared |
| Queue | In-process (default) or Redis from a free plan | Free Redis plans have request/size caps |
| AI | Ollama locally, or a free-tier OpenAI-compatible API | Quotas and terms change |
| Email | Your own SMTP | Provider daily caps; WhatsApp/others may charge |

Set `CLIENT_URL` (CORS + reset links) and `PUBLIC_URL` (unsubscribe links, must be reachable from the internet) on the backend, serve everything over HTTPS, and keep `RUN_WORKER=true` on exactly one instance if you use the in-process queue.

## Architecture

```
backend/src
  config/ models/ routes/ middleware/ utils/ docs/ jobs/ queues/ webhooks/
  services/ email/ ai/ campaigns/ contacts/ realtime.js     (one folder per channel; only email is implemented)
frontend/src  pages/ components/ context/
```
Sending flow: start campaign → audience filter (consent, status, suppression, dedupe) → personalised `Message` documents (unique per campaign+contact+step) → queue with per-minute spacing → worker atomically claims `queued→sending`, re-validates eligibility, enforces daily limit, sends, records result. Temporary SMTP errors retry with exponential backoff (4 attempts); permanent errors do not. A message found stuck in `sending` after a crash is marked failed for review rather than re-sent, so no duplicates.

## Security notes
bcrypt (bcryptjs) password hashing, JWT auth, per-user data isolation on every query, AES-256-GCM encrypted SMTP credentials, Zod validation, HTML sanitising of email content, helmet, CORS allow-list, rate limits (stricter on auth and AI), signed unsubscribe tokens, signed webhooks, upload type/size limits, CSV-formula-injection protection on export. The JWT is stored in `localStorage`; for a hardened deployment consider moving to httpOnly cookies. The `xlsx` package has known advisories for untrusted files: imports are limited to 5 MB / 5,000 rows, and you can swap in `exceljs` if you need stricter handling.

## Testing status
Automated tests cover personalisation, encryption, unsubscribe tokens, content checks, CSV parsing/export, SMTP error classification, HTML sanitising, auth enforcement, validation, webhook signatures. The frontend builds cleanly. **Flows that need a live MongoDB, SMTP account or Redis (importing into the DB, sending, queue recovery, scheduler) were written carefully but could not be executed in the environment this zip was produced in. Run one end-to-end pass with a 2–3 contact test list to your own address before real use.**
