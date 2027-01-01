# Telebey Social Chatbot (`apps/telebey-social`)

Official multi-platform social chatbot for **Telebey Oü** (`telebey.com`, `telebey.isp@gmail.com`) targeting **Dubai (UAE)** and **Saudi Arabia** first, built for Docker deployment on **AWS Singapore (`ap-southeast-1` primary)** with **AWS Stockholm (`eu-north-1`)** and **AWS Frankfurt (`eu-central-1`)** secondary hosts.

---

## Core Guardrails & Brand Policy

- **Secrets backend-only:** All API tokens, signing secrets, and admin tokens live strictly in server environment variables (`.env` with `chmod 600`, never committed to git or printed in logs).
- **Two doors:** Port `3008` is for the platforms: only `/webhooks/*` and `/health`, and only what they signed. Port `3009` is for Admin alone and is never on the internet: what customers wrote, and the buttons to answer them, are only there.
- **Locked data:** Messages, names, ids, replies and backups are locked with AES-256-GCM and `DATA_KEY` before they reach the disk. Without that key nobody can read them, so keep a copy of it somewhere else. Messages go after 90 days, spam after 14, the list of who did what after 180.
- **Honest replies:** Only the fixed replies in [`config/replies.json`](./config/replies.json) go out by themselves, and they say that they are automatic. What AI writes is a draft that always waits for a person, and nothing ever claims to be a person.
- **Truthfulness & pre-launch facts:** Telebey is **not launched yet (0 customers)**. eSIM for UAE, Saudi Arabia, and travel is **coming soon**. Zero fake prices, zero fake coverage.
- **Custom SPN `TELEBEY`:** Never promised until tested on a real eSIM in **Dubai on du and Etisalat** across **iPhone and Android**.
- **Multilingual replies:** Auto-detects **English (`en`)**, **Arabic (`ar`)**, **Dutch (`nl`)**, and **French (`fr`)**. Short plain sentences only: zero emojis, zero markdown bullets/stars, zero AI clichés.
- **Human approval in Slack:** Bots **never** refund, pay, sign contracts, or change carriers. Sensitive intents (see `sensitiveIntentsRequiringApproval` in [`config/telebey-prompt.json`](./config/telebey-prompt.json)), and everything urgent or about the network, are held in `pending_approval`. Somebody decides in Admin, or in Slack with the **Approve**, **Edit** (opens modal), and **Reject** buttons. In Slack only the people in `SLACK_ALLOWED_USERS` can press them. They are routed to:
  - `#customer-support`
  - `#customer-escalations` (urgent complaints, partners, investors)
  - `#finance` (refund/payment/billing)
  - `#network-incidents` (eSIM/carrier/SPN network issues)
- **Privacy-safe logging:** Passwords, OTP/verification codes, bearer tokens, card numbers, and `LPA:1$` codes are automatically redacted (`[REDACTED]`) before any DB or log write.
- **Official APIs only:** Zero password scraping and zero TOS-breaking automation.

---

## Official Webhook URLs to Paste per Platform

Assume your HTTPS domain is `https://social.telebey.com` (automatic Let's Encrypt TLS via Caddy):

| Platform | Handle | Webhook URL to Paste | Verification Method |
| --- | --- | --- | --- |
| **Instagram (DMs & Comments)** | `@telebey.is` | `https://social.telebey.com/webhooks/meta` | `META_VERIFY_TOKEN` + `X-Hub-Signature-256` (`META_APP_SECRET`) |
| **Threads (Comments/Replies)** | `@telebey.is` | `https://social.telebey.com/webhooks/meta` | `META_VERIFY_TOKEN` + `X-Hub-Signature-256` (`THREADS_APP_SECRET`) |
| **Facebook Page & Messenger** | `telebey.is` / `telebeyhq` | `https://social.telebey.com/webhooks/meta` | `META_VERIFY_TOKEN` + `X-Hub-Signature-256` (`META_APP_SECRET`) |
| **WhatsApp Business Cloud API** | `telebey.com` | `https://social.telebey.com/webhooks/whatsapp` | `WHATSAPP_VERIFY_TOKEN` + `X-Hub-Signature-256` (`META_APP_SECRET`) |
| **Telegram Bot API** | `@telebeyhq_bot` (no dot possible, must end in `bot`) | `https://social.telebey.com/webhooks/telegram` | `X-Telegram-Bot-Api-Secret-Token` (`TELEGRAM_WEBHOOK_SECRET`) |
| **Discord Bot Interactions** | `telebey.is` / `telebeyhq` | `https://social.telebey.com/webhooks/discord` | Ed25519 `X-Signature-Ed25519` + `X-Signature-Timestamp` (`DISCORD_PUBLIC_KEY`) |
| **X (Twitter) API v2** | `@telebeyhq` (no dot possible) | `https://social.telebey.com/webhooks/x` | CRC `GET` + `X-Twitter-Webhooks-Signature` (`X_API_CONSUMER_SECRET`) |
| **TikTok** | `@telebey.is` / `@telebeyhq` | Not possible yet, see below | `TikTok-Signature` with a time in it (`TIKTOK_CLIENT_SECRET`) |
| **LinkedIn Community API** | `telebey.is` / `telebeyhq` | `https://social.telebey.com/webhooks/linkedin` | `challengeCode` + `X-LI-Signature` HMAC-SHA256 (`LINKEDIN_CLIENT_SECRET`) |
| **YouTube Data API v3** | `@telebey.is` / `@telebeyhq` | None: the chatbot looks for new comments every 5 minutes | `YOUTUBE_API_KEY` |
| **Reddit** | `u/telebey_is` / `u/telebeyhq` | Not possible yet, see below | `X-Telebey-Reddit-Signature` with a time in it (`REDDIT_WEBHOOK_SECRET`) |
| **Slack Interactive Buttons** | Telebey Workspace | `https://social.telebey.com/webhooks/slack/interactions` | `X-Slack-Signature` HMAC-SHA256 (`SLACK_SIGNING_SECRET`) |

> **Pinterest, Snapchat, Medium, and Substack** (`telebey.is` / `telebeyhq`): Listed in [`config/accounts.json`](./config/accounts.json) as official brand-presence accounts. No unofficial scraping or fake DM automation is used; direct replies route to `telebey.isp@gmail.com`.

---

## Platform Setup Steps

### 1. Meta (Instagram `@telebey.is`, Threads `@telebey.is`, Facebook Page)
1. Create a Meta App (Business type) in [Meta for Developers](https://developers.facebook.com).
2. Add **Messenger**, **Instagram**, and **Threads** products.
3. Paste Callback URL `https://social.telebey.com/webhooks/meta` and your `META_VERIFY_TOKEN`.
4. Subscribe to fields: `messages`, `comments`, `feed` (Facebook), `replies` (Threads).
5. Put `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_PAGE_ACCESS_TOKEN`, `INSTAGRAM_BUSINESS_ACCOUNT_ID`, `FACEBOOK_PAGE_ID`, `THREADS_APP_SECRET` (the Threads app has a secret of its own), `THREADS_ACCESS_TOKEN`, and `THREADS_USER_ID` into `.env`.
6. Instagram, Messenger and WhatsApp only take an answer within 24 hours after the last message of the customer. Admin shows until when.

### 2. WhatsApp Business Cloud API
1. In the same Meta App, add **WhatsApp** → Configuration.
2. Paste Callback URL `https://social.telebey.com/webhooks/whatsapp` and `WHATSAPP_VERIFY_TOKEN`, subscribe to `messages`.
3. Put `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` into `.env`.

### 3. Telegram Bot API
1. Create your bot via `@BotFather` (for example `@telebeyhq_bot`: a name can't have a dot and has to end in `bot`) and copy the token to `TELEGRAM_BOT_TOKEN`.
2. Generate a webhook secret (`openssl rand -hex 24`) and set `TELEGRAM_WEBHOOK_SECRET`.
3. Register the official webhook:
   ```bash
   curl -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
     -H "Content-Type: application/json" \
     -d "{\"url\":\"https://social.telebey.com/webhooks/telegram\",\"secret_token\":\"${TELEGRAM_WEBHOOK_SECRET}\"}"
   ```

### 4. Discord Bot
1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications).
2. Copy **Public Key** → `DISCORD_PUBLIC_KEY`, **Application ID** → `DISCORD_APPLICATION_ID`, **Bot Token** → `DISCORD_BOT_TOKEN`.
3. Set **Interactions Endpoint URL** to `https://social.telebey.com/webhooks/discord` (Discord immediately verifies Ed25519 PING/PONG).

### 5. X (Twitter), TikTok, Reddit, LinkedIn, YouTube (Official APIs Only)
- **X:** Configure Account Activity / API v2 webhook (`https://social.telebey.com/webhooks/x`) when your X API tier permits, and set `X_API_CONSUMER_KEY`, `X_API_CONSUMER_SECRET`, `X_ACCESS_TOKEN` and `X_ACCESS_TOKEN_SECRET` of the account itself. A bearer token isn't enough: X only lets the account itself write.
- **LinkedIn:** Request **Community Management API** approval, register `https://social.telebey.com/webhooks/linkedin`, and set `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_ACCESS_TOKEN`, `LINKEDIN_ORGANIZATION_URN`. LinkedIn stops with a version of its API after about a year, so raise `LINKEDIN_VERSION` every year.
- **YouTube:** YouTube only tells programs about new videos, not about comments, so the chatbot looks itself. Set `YOUTUBE_CHANNEL_ID` and `YOUTUBE_API_KEY` to read, and `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` and `YOUTUBE_REFRESH_TOKEN` (scope `youtube.force-ssl`) to answer.
- **TikTok:** TikTok has no official way for an ordinary program to read or answer comments. Answer in the TikTok app.
- **Reddit:** Reddit has no webhooks and has to approve new programs first. Answer on Reddit.
- **A program of your own** may pass messages of TikTok or Reddit on to `/webhooks/tiktok` and `/webhooks/reddit` as `{ "id", "kind", "sender_id", "sender_handle", "thread_id", "text" }`, signed as `t=<seconds>,s=<hex HMAC-SHA256 of "t.body">`. The chatbot then sorts them and writes a draft, but somebody has to answer there.

### 6. Slack Approvals
1. In your Telebey Slack App → **Interactivity & Shortcuts**, enable Interactivity and set Request URL to `https://social.telebey.com/webhooks/slack/interactions`.
2. Set `SLACK_SIGNING_SECRET`, bot tokens, and channel IDs (`SLACK_CHANNEL_CUSTOMER_SUPPORT`, `SLACK_CHANNEL_CUSTOMER_ESCALATIONS`, `SLACK_CHANNEL_FINANCE`, `SLACK_CHANNEL_NETWORK_INCIDENTS`).
3. Set `SLACK_ALLOWED_USERS` to the Slack ids of the people who may decide. Being in the channel isn't enough. Empty means nobody: then it only works in Admin.

---

## Test Mode First (1 Test DM per Platform)

Before switching `TEST_MODE=false`, run the built-in signed webhook proof suite (sends 1 verified test DM/comment per platform across English, Arabic, Dutch, and French, tests Slack Approve/Edit/Reject, spam filter, secret redaction, and hot DB backup):

```bash
pnpm -C apps/telebey-social test
pnpm -C apps/telebey-social test:dms
```

---

## Multi-Region AWS Docker Deployment & HTTPS

1. Provision Docker + Docker Compose on your AWS EC2 hosts (only ports `80` and `443` open to everybody in the Security Group; `3009` only for the private address of Admin):
   - **Primary:** AWS Singapore (`ap-southeast-1`) — DNS `social.telebey.com`
   - **Secondary 1:** AWS Stockholm (`eu-north-1`) — `AWS_REGION=eu-north-1`
   - **Secondary 2:** AWS Frankfurt (`eu-central-1`) — `AWS_REGION=eu-central-1`

   Only one server works at a time, because each has a database of its own. To move to another one, see [Backups](#backups).
2. On each server, create `/opt/telebey-social/.env` from `.env.example`, insert your secrets, set `TEST_MODE=true` first, and run `chmod 600 /opt/telebey-social/.env`. Use the same `DATA_KEY` on every server.
3. Deploy with [`deploy/aws-deploy.sh`](./deploy/aws-deploy.sh):
   ```bash
   # Primary (Singapore)
   SSH_HOST=ubuntu@<singapore-ec2-ip> AWS_REGION=ap-southeast-1 ./apps/telebey-social/deploy/aws-deploy.sh

   # Secondary (Stockholm)
   SSH_HOST=ubuntu@<stockholm-ec2-ip> AWS_REGION=eu-north-1 ./apps/telebey-social/deploy/aws-deploy.sh

   # Secondary (Frankfurt)
   SSH_HOST=ubuntu@<frankfurt-ec2-ip> AWS_REGION=eu-central-1 ./apps/telebey-social/deploy/aws-deploy.sh
   ```
4. **HTTPS:** Caddy automatically obtains and renews Let's Encrypt TLS certificates for `SOCIAL_DOMAIN`. It only passes on `/webhooks/*` and `/health`; every other address is a 404.
5. **Health check:** `GET https://social.telebey.com/health` returns HTTP `200` and `{"ok":true}` when the database works. Numbers are only in Admin.
6. **Admin Dashboard:** Set `TELEBEY_SOCIAL_API_URL` (the private door, for example `http://10.0.1.5:3009`) and `TELEBEY_SOCIAL_ADMIN_TOKEN` (matching `ADMIN_API_TOKEN`, at least 32 characters) in `apps/admin`, then open **Telebey → Social Chatbot** (`/telebey/social`). When Admin runs on another server, set `ADMIN_BIND` here to the private address of this server. Admin signs every question, and the name of who decides comes from who is signed in there.
7. **Go Live:** After confirming test DMs in Slack and Admin, change the replies in `config/replies.json` when Telebey is open, set `TEST_MODE=false` in `.env` and run `docker compose up -d`.

---

## Backups

The `backup` container makes a copy every 24 hours ([`scripts/backup.mjs`](./scripts/backup.mjs)): taken while the chatbot works, opened and checked, locked with `DATA_KEY`, and unlocked again to see whether it gives back the same. It brings each copy to the buckets in `S3_BACKUP_BUCKET_PRIMARY`, `S3_BACKUP_BUCKET_STOCKHOLM` and `S3_BACKUP_BUCKET_FRANKFURT`, and tries again when one was away. Admin shows when the last good one was made and what went wrong.

- A key or role that may only do `s3:PutObject` is enough. Turn on versioning or Object Lock on the buckets, so nobody can throw copies away. With a role on EC2, set the metadata hop limit to 2 so a container can use it.
- **Put one back, or move to another server.** Stop the old server first, then on the new one:
  ```bash
  docker compose stop telebey-social
  docker compose run --rm backup node scripts/backup.mjs --restore singapore:telebey-social-<time>.backup
  docker compose up -d
  ```
  What was there before stays next to it with another name. For this the key also needs `s3:GetObject`. Then point the DNS name to the new server.
- **Another `DATA_KEY`:** put the new one in `DATA_KEY` and the old one in `DATA_KEY_OLD`, start once, and take the old one away. Backups from before still need the old key, so keep it as long as you keep those.
