# Arabic Diraco web banking (sandbox)

Customer web banking for the banking API (`/api/v1/banking`). **Sandbox
only**: Arabic Diraco is not a licensed bank; every customer, balance, card and payment here is simulated.

- Customer area: `/c/{reference}` (overview, activity, pay & transfer, transfers, beneficiaries, cards, team,
  notifications, profile). The operations and compliance console is in the admin app under `/banking` (D10).
- Sign-in uses the platform API; tokens live only in httpOnly, SameSite=Strict cookies and every API call is made by
  this server. See decision D9 in `docs/banking/DECISIONS.md`.
- Style: DESIGN.md (tokens copied from `apps/web/src/app.css`), English and Arabic (RTL), light and dark.

```bash
pnpm install --filter @arabicdiraco/banking
ARABICDIRACO_API_URL=http://localhost:5264 pnpm --filter @arabicdiraco/banking dev     # http://localhost:3005
pnpm --filter @arabicdiraco/banking check && pnpm --filter @arabicdiraco/banking test

# End-to-end against a running API (seeded development users), the built app and the built admin:
pnpm --filter @arabicdiraco/banking build && pnpm --filter @arabicdiraco/admin build
ARABICDIRACO_API_URL=http://localhost:5264 PORT=3005 ORIGIN=http://localhost:3005 node apps/banking/build &
NUXT_PUBLIC_ARABIC_DIRACO_API_URL=http://localhost:5264 NUXT_ARABIC_DIRACO_INTERNAL_API_URL=http://localhost:5264 \
  PORT=3001 node apps/admin/.output/server/index.mjs &
BANKING_URL=http://localhost:3005 ADMIN_URL=http://localhost:3001 API_URL=http://localhost:5264 \
  SHOTS=docs/screenshots/banking node apps/banking/scripts/e2e.mjs
```

Environment: `ARABICDIRACO_API_URL` (server-side only). Use synthetic data only.
