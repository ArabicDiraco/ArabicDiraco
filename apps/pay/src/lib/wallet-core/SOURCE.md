# Source

Vendored from [cryptoyasenka/wdk-wallet-web](https://github.com/cryptoyasenka/wdk-wallet-web) (`packages/wallet-core`, commit db4a18e), MIT licence (see `LICENSE`).

Diraco Pay changes are marked `Diraco Pay` in the code:

- TRON support (`wdk/wdk-core.ts`, `wdk/types.ts`, `chains/index.ts`), via `@tetherto/wdk-wallet-tron`.
- A changeable token list (`setAssets` / `getAssets`) and string token symbols, so payers can add tokens.
- `exportSeedPhrase()` for the backup screen (needs the passphrase).
- Clear send errors (`InsufficientFundsError`, `NetworkUnavailableError`, `FeeLimitError`), a balance check before quoting, and fixed error names that survive minification.
- Optional fixed Bitcoin fee rate (for regtest, which has no fee estimates).
- Browser globals for the worker (`wdk/worker-globals.ts`) and the worker URL for Vite.
- Upgraded to `@tetherto/wdk` 1.0.0-beta.24 and matching wallet packages.

`@tetherto/*` may only be imported in `src/wdk/`.
