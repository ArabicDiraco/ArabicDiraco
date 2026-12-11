# Arabic Diraco web banking (sandbox)

Customer web banking and the operations / compliance console for the banking API (`/api/v1/banking`). **Sandbox
only**: Arabic Diraco is not a licensed bank; every customer, balance, card and payment here is simulated.

- Customer area: `/c/{reference}` (overview, activity, pay & transfer, transfers, beneficiaries, cards, team,
  notifications, profile). Operations: `/ops` (needs `banking.*` permissions in the API).
- Sign-in uses the platform API; tokens live only in httpOnly, SameSite=Strict cookies and every API call is made by
  this server. See decision D9 in `docs/banking/DECISIONS.md`.
- Style: DESIGN.md (tokens copied from `apps/web/src/app.css`), English and Arabic (RTL), light and dark.

```bash
pnpm install --filter @arabicdiraco/banking
ARABICDIRACO_API_URL=http://localhost:5264 pnpm --filter @arabicdiraco/banking dev     # http://localhost:3005
pnpm --filter @arabicdiraco/banking check && pnpm --filter @arabicdiraco/banking test

# End-to-end against a running API (seeded development users) and a built app:
pnpm --filter @arabicdiraco/banking build
ARABICDIRACO_API_URL=http://localhost:5264 PORT=3005 ORIGIN=http://localhost:3005 node apps/banking/build &
BANKING_URL=http://localhost:3005 SHOTS=docs/screenshots/banking node apps/banking/scripts/e2e.mjs
```

Environment: `ARABICDIRACO_API_URL` (server-side only). Use synthetic data only.
