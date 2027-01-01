# Telebey (`telebey.com`) — Telecom eSIM Website & Slack Workspace Integration

Telebey is a SvelteKit telecom eSIM platform for **UAE, Saudi Arabia, GCC, Europe, and global travel**, backed by SQLite/libSQL (`@libsql/client`), Stripe checkout (test mode first), switchable wholesale eSIM providers, real-data Diraco Admin dashboards, and an 8-bot Slack workspace integration running over **Socket Mode** and the **Slack Web API**.

---

## Security & Operational Policies

1. **Backend-only secrets:** Never put Slack bot tokens, Socket Mode app tokens, signing secrets, Stripe secret keys, or eSIM provider credentials in frontend code, chat messages, email, or git. Set all secrets strictly via server environment variables (see [`.env.example`](./.env.example)).
2. **Human approval for Finance:** Bots **never** pay, issue refunds, or sign contracts automatically. Every finance alert includes **Approve**, **Reject**, and **Escalate** buttons that log a human operator decision in `telebey_slack_approvals` and `telebey_audit_logs` only. Only the first decision counts.
3. **Verified real data only:** The Admin dashboard (`/telebey`, `/telebey/statistics`, `/telebey/slack`) and `#company-kpis` daily summary query verified SQLite rows directly — zero mock or estimated numbers.
4. **No customer data in Slack:** Messages say what happened and link to Admin (`ADMIN_ORIGIN`), where somebody has to sign in to see who it is about. Names, email addresses and phone numbers never go there.
5. **Custom SPN `TELEBEY` verification gate:** Do **not** promise custom `TELEBEY` carrier/SPN branding publicly until it has been verified on a real physical/eSIM device in **Dubai on both `du` and `Etisalat (e&)`**. Keep `TELEBEY_SPN_VERIFIED=false` until field testing passes.

---

## Website Features (`apps/telebey`)

| Feature | Route | Description |
| --- | --- | --- |
| Home Page | `/en` (and `/ar`) | Telebey telecom eSIM for UAE, Saudi Arabia & global travel |
| eSIM Packages | `/en/plans` | UAE, Saudi Arabia, GCC, Europe & Global eSIM packages with region filters, compare view, and country search |
| Stripe Checkout | `/en/cart` + `/api/payments/stripe` | Stripe Checkout (test mode first) with signed webhook verification and failed-payment alerts to `#finance` |
| Customer Account | `/en/account`, `/en/activate`, `/en/manage-data`, `/en/order-history` | eSIM QR code installation (`LPA:1$...`), data use with the time it was measured, renewals and top-ups |
| Support Form & Messages | `/en/mail` + floating **Message us** button | Submits tickets to `POST /api/telebey/messages` (SQLite + Telebey Customer bot in `#customer-support`) |
| Admin Dashboard (`apps/admin`) | `/telebey`, `/telebey/supplier`, `/telebey/slack`, `/telebey/orders`, `/telebey/sims`, `/telebey/statistics` | Verified live data, switchable eSIM provider status, SPN Dubai gate, 8-bot Slack console, human approval queue |

---

## Pictures of the Website

| What | Source | Make it again |
| --- | --- | --- |
| Photo behind the card on the home page, Business and HomeNet | `photos/sofa.jpg`, `photos/office.jpg`, `photos/homenet.jpg` | `pnpm photos` → `static/photos/`, and `static/scenes/homenet-*` |
| The ad: the block on the home page and the pictures for social media, in English and Arabic | `ads/` (person cut out, light, app screens) | `pnpm ads` → `static/photos/offer-*`, `static/app/offer*`, `ads/telebey-uae-*.jpg` |
| Film with the deals | `scripts/build-film.mjs` | `pnpm film` → `static/film/` |
| Drawing of the office | `scripts/build-scenes.mjs` | `pnpm scenes` → `static/scenes/business-*` |

- The photo on HomeNet (`static/scenes/homenet-*.webp`) still says “Unsplash+” all over. Download the clean one before the site goes live, put it in `photos/homenet.jpg` (1470 × 980) and run `pnpm photos`.
- The price in the ad on the home page is always today’s price of the UAE package. The pictures for social media are fixed: change `PLAN` in `scripts/build-ads.mjs` when the price changes and run `pnpm ads` again.
- In Admin > Website Text & Pictures > Pictures and video you choose what is behind each card, or replace it. Under *Home page sections* the ad can be hidden.
- On the site the ad is called “offer”: ad blockers hide everything with “ad” in its name.

## Slack Workspace Connection (8 Isolated Bots + Socket Mode)

Each installed bot is restricted strictly to its own allowed channels in [`src/lib/server/slack/bots.ts`](./src/lib/server/slack/bots.ts). Attempts to post outside a bot's allowed channels are blocked and logged.

| Bot | Env Token Variable | Allowed Channels | Triggers |
| --- | --- | --- | --- |
| **Telebey Central AI** | `SLACK_BOT_TOKEN_CENTRAL_AI` | `#company-general`, `#test` | New customer signups, `/telebey` slash command, private-channel tests |
| **Telebey Network** | `SLACK_BOT_TOKEN_NETWORK` | `#sim-esim-operations`, `#network-incidents` | eSIM provisioning / activation failures |
| **Telebey Dev** | `SLACK_BOT_TOKEN_DEV` | `#engineering`, `#devops` | Unhandled HTTP 500+ website errors |
| **Telebey Security** | `SLACK_BOT_TOKEN_SECURITY` | `#incidents` | Urgent incidents & escalations |
| **Telebey Customer** | `SLACK_BOT_TOKEN_CUSTOMER` | `#customer-support` | Questions from the support form and the message button |
| **Telebey Finance** | `SLACK_BOT_TOKEN_FINANCE` | `#sales`, `#finance` | New orders (`#sales` + `#finance`), payment failures (`#finance`) — human approval required |
| **Telebey HR** | `SLACK_BOT_TOKEN_HR` | `#hr` | HR channel operations |
| **Telebey Executive** | `SLACK_BOT_TOKEN_EXECUTIVE` | `#executive-management`, `#company-kpis` | Urgent incidents (`#executive-management`), verified daily KPI summaries (`#company-kpis`) |

### Who may do something in Slack

`SLACK_ALLOWED_USERS` holds the Slack member IDs (`U0123456789`, split by commas) of who may press the buttons and use `/telebey`. Empty means nobody can do that in
Slack; in Admin it always works. A decision is written down with the Slack member's name, and a button that somebody else already pressed says so.

At most 40 messages of one kind go out in an hour (120 for orders, 10 for website errors), so a storm of errors doesn't bury the rest.

### Slack Commands & Interactive Actions

- **Slash command:** `/telebey` (handled by Telebey Central AI via Socket Mode or `POST /api/slack/commands`)
  - `/telebey status` — system, provider, SPN gate, and Socket Mode status
  - `/telebey kpis` — verified live DB snapshot (orders, net revenue, active eSIMs, open support tickets)
  - `/telebey kpis post` — post verified daily summary to `#company-kpis`
  - `/telebey provider` — the eSIM providers that sell now and Dubai SPN verification state
  - `/telebey approvals` — pending human-approval queue
  - `/telebey incident <details>` — dispatch urgent incident to `#incidents` & `#executive-management`
- **Interactive buttons:** **Approve**, **Reject**, **Escalate** (handled via Socket Mode or `POST /api/slack/interactions`, verified with `SLACK_SIGNING_SECRET` HMAC-SHA256). Clicking **Escalate** automatically dispatches an urgent incident to `#incidents` (Security) and `#executive-management` (Executive).

---

## Switchable eSIM Provider API

**Zetexa and Firsty sell side by side.** Connect them in Admin > Suppliers: fill in the keys, and the server finds the package for each plan, buys at the cheapest one, delivers
the eSIM and watches the wallet. The keys can also be set on the server, and the others only there. `SUPPLIER` takes one or more of these, with commas:

| `SUPPLIER` value | Provider | Required Env Vars | Written after |
| --- | --- | --- | --- |
| `zetexa` | Zetexa | `ZETEXA_ACCESS_TOKEN`, `ZETEXA_EMAIL`, `ZETEXA_PASSWORD` (optional `ZETEXA_API_URL`, `ZETEXA_WEBHOOK_SECRET`) | Their API documents |
| `firsty` | Firsty | `FIRSTY_CLIENT_ID`, `FIRSTY_CLIENT_SECRET` (optional `FIRSTY_API_URL`, `FIRSTY_ESIM_VARIANT`) | Their API documents |
| `telnyx` | Telnyx | `TELNYX_API_KEY` (optional `TELNYX_PUBLIC_KEY`, `TELNYX_SPN`, `TELNYX_SIM_CARD_GROUP_ID`) | Their own library |
| `miragetel` | MirageTEL | `MIRAGETEL_API_KEY`, `MIRAGETEL_API_URL` | **Nothing, not proven** |
| `sudarva` | Sudarva | `SUDARVA_API_KEY`, `SUDARVA_API_URL` | **Nothing, not proven** |

No API documents could be found for the last two, so their addresses and fields are guesses. Admin and Go Live say so. Ask the supplier for its documents and a test
account, and have its file in `src/lib/server/supplier/` checked before anybody pays.

Lines stay with the supplier they came from, so leave its keys where they are until the last one ends. [docs/telecom.md](../../docs/telecom.md) has the
rest: setting up each one, which package a plan gets, and what happens when a supplier is down.

---

## Setup Steps

### 1. Configure Environment Variables

Copy the example file (contains variable names only, never secrets):

```bash
cp apps/telebey/.env.example apps/telebey/.env
```

Fill in your server-side secrets in `apps/telebey/.env` (or your cloud secret manager):
- `SESSION_SECRET` (`openssl rand -hex 32`)
- Stripe **test** keys first: `STRIPE_SECRET_KEY=sk_test_...` and `STRIPE_WEBHOOK_SECRET=whsec_...`
- The eSIM suppliers can wait: connect Zetexa and Firsty in Admin > Suppliers, with their test accounts first
- `SLACK_ALLOWED_USERS`, `SLACK_SIGNING_SECRET`, per-bot `SLACK_BOT_TOKEN_*`, Socket Mode `SLACK_APP_TOKEN_*` (with `connections:write` scope), and `SLACK_CHANNEL_*` IDs.

### 2. Invite Each Slack Bot ONLY to Its Own Channels

In your Telebey Slack workspace:
1. Create a private test channel (e.g. `#telebey-bot-test`), invite **Telebey Central AI**, and set its channel ID as `SLACK_CHANNEL_TEST`.
2. Invite each of the 8 bots **only** to its assigned channels listed in the table above.
3. Enable **Socket Mode** in each Slack app and generate an App-Level Token (`connections:write`).
4. Register the `/telebey` slash command and enable **Interactivity** on the Telebey Central AI app.

### 3. Test Slack in Your Private Channel First

Run the private-channel test script before enabling production channels:

```bash
set -a; source apps/telebey/.env; set +a
node apps/telebey/scripts/test-slack.mjs
```

Or click **Send a test** in Diraco Admin → **Telebey** → **Slack & Bots** (`/telebey/slack`). That page also says what is still missing.

### 4. Start Telebey & Verify

```bash
pnpm -C apps/telebey dev
# Typecheck & tests
pnpm -C apps/telebey check
pnpm -C apps/telebey test
```

### 5. Dubai SPN `TELEBEY` Field Test Checklist

Before marketing custom `TELEBEY` carrier name / SPN on `telebey.com`:
1. Provision a real eSIM from the selected provider.
2. Install and test in **Dubai** on **du** and **Etisalat (e&)** on iOS and Android devices.
3. Confirm network attachment, data throughput, and SPN display on both carriers.
4. Only after both pass, set `TELEBEY_SPN_VERIFIED=true` in backend env.
