# Diraco Pay crypto wallet

A self-custodial, multi-chain wallet in the customer dashboard (**Dashboard → Wallet**). The keys are made and kept in the payer's browser; DIRACO's servers never see a recovery phrase, a private key or the wallet passphrase.

> **Status: test networks only.** Mainnet (real money) is locked. It stays locked until the wallet has passed an independent security review and the regulatory work for offering a self-custodial wallet is done (see [Before mainnet](#before-mainnet)).

## What it does

| Feature | How |
|---|---|
| Create wallet | 12-word BIP-39 phrase, made in the browser; the payer writes it down and passes a 3-word check |
| Import wallet | From an existing 12/24-word phrase |
| Secure unlock | Passphrase (min. 10 characters) → PBKDF2-SHA256, 600,000 rounds → AES-256-GCM key that opens the stored phrase. Auto-lock after 1–60 minutes without activity (setting) |
| Several wallets | Add or import more wallets; switch in Settings (each has its own passphrase) |
| Several accounts | BIP-44 accounts 1, 2, 3 … per wallet, each with its own addresses on every chain; rename |
| Portfolio | Live balances read from each chain (native coin + tokens), refreshed every 30 s |
| Send | Native coins and tokens; address check per chain; amount check against the balance; fee estimate; review screen; confirm |
| Confirmations | After sending, the status (pending → confirmed / failed) and number of confirmations are followed until final |
| Receive | Address per chain, copy button, QR code; optional amount → payment request URI (BIP-21, EIP-681, Solana Pay, `tron:`) |
| QR scanning | Camera (where the browser allows it) or a photo of a QR code; fills in address, amount and asset |
| History | Incoming and outgoing transfers per account, with confirmations and a link to the block explorer |
| Swap | Trade one coin for another on the same network through Uniswap v3: live price, minimum you get, price effect, market and network fee; Ethereum, Polygon, Arbitrum, Base, BNB Chain |
| Earn | Lend USDC or USDT through Aave v3, see the yearly rate and the interest, withdraw a part or everything |
| Tokens | Add any ERC-20 / SPL / TRC-20 by contract address (symbol and decimals are read from the chain); hide and restore tokens |
| Backup & recovery | Show the recovery phrase again after entering the passphrase; importing that phrase anywhere restores the same addresses |
| Address management | All addresses of every account in Settings, with copy buttons |
| Network selection | Local test chains / public test networks / mainnet (locked), each fully separate |
| Settings | Wallet and account names, auto-lock, backup, remove wallet from this device |

## Chains and assets

| Chain | Native | Tokens | Local test chain | Public test network |
|---|---|---|---|---|
| Bitcoin | BTC (native SegWit, `bc1`/`bcrt1`) | – | bitcoind regtest + Fulcrum | testnet, only with an Electrum-over-WebSocket server (`WALLET_BTC_TESTNET_ELECTRUM_WS`) |
| Ethereum | ETH | USDT, USDC, any ERC-20 | Anvil 31337 | Sepolia (Circle test USDC) |
| Polygon | POL | USDT, USDC, any ERC-20 | Anvil 31338 | Amoy (Circle test USDC) |
| Arbitrum | ETH | USDT, USDC, any ERC-20 | Anvil 31339 | Arbitrum Sepolia (Circle test USDC) |
| Base | ETH | USDC, any ERC-20 | – | Base Sepolia (Circle test USDC) |
| BNB Chain | BNB | USDT, USDC, any BEP-20 | – | BNB testnet (BNB only) |
| Solana | SOL | USDT, USDC, any SPL token | solana-test-validator | devnet (Circle test USDC) |
| TRON | TRX | USDT, USDC, any TRC-20 | java-tron private net | Nile (Nile USDT) |

Mainnet uses the canonical USDT and USDC contracts on each chain (`src/lib/wallet/networks.ts`).

## Swap and Earn

Both talk straight to the public contracts on the chain. There is no DIRACO server, no middleman API and no API key in between, and DIRACO adds no fee.

| | Networks | Public test networks |
|---|---|---|
| Swap (Uniswap v3: QuoterV2 + SwapRouter02) | Ethereum, Polygon, Arbitrum, Base, BNB Chain | Sepolia, Arbitrum Sepolia, Base Sepolia |
| Earn (Aave v3) | Ethereum (USDT, USDC), Polygon (USDC), Arbitrum (USDT, USDC), Base (USDC), BNB Chain (USDT, USDC) | Arbitrum Sepolia (USDC) |

Rules the signing worker enforces itself (`wallet-core/src/wdk/defi.ts`), so a bug or attack in the page can't get around them:

- The page names coins and amounts. It can't pass calldata, a contract to call or a receiver. Only the contracts listed in `networks.ts` are called, and the result always goes to the signing account.
- Approvals are for the exact amount of one trade or deposit, never unlimited. (USDT on Ethereum is reset to 0 first, as that contract requires.)
- A swap is priced again right before signing. It is refused if the market gives less than the agreed minimum, or if that minimum is more than 5% under the market. Swaps expire after 10 minutes.

The page also warns, and asks for a tick, when a trade moves the price by 3% or more. Routes are one pool, or two pools through the wrapped native coin; the wallet doesn't split a trade over several markets, so very large trades can get a better price elsewhere.

`tools/wallet-defi/check-addresses.mjs` compares every contract address with Uniswap's and Aave's published lists (all matched on 22 December 2026). Run it again after changing an address.

### What was tested, and where

**Swap and Earn, on a local chain with the real Uniswap v3 and Aave v3 contracts** (`src/lib/wallet/defi.integration.test.ts`, 10 tests, and in the browser at phone size): native coin to token, token to native coin, a two-pool route, exact approvals, refusal after a price move, refusal of tampered quotes, no market, too little balance, deposit, a year of interest, partial and full withdrawal, a busy server, and the history.

**Swap and Earn on Ethereum mainnet, reading only** (22 December 2026, nothing signed or sent): prices for ETH, USDT and USDC in line with CoinGecko, and the Aave rates for USDT and USDC. No real swap or deposit has been made on any public network.

**Tested end to end on the local test chains** (real nodes running on this machine, real signing and broadcasting, no mocks):

- `src/lib/wallet/devnet.integration.test.ts` (14 tests): addresses for all six chains; live balances; fee quote, send and confirmation of BTC, ETH, USDT (Ethereum), USDC (Polygon), USDC (Arbitrum), SOL, USDC (Solana), TRX and USDT (TRON); receipt on a second account; incoming history with confirmations; refusal of a send above the balance.
- In the browser (production build): create wallet with backup check, a second account, funding, nine sends from the UI (one started by scanning a QR image from the Receive screen), refusal of a wrong-network address and of too large an amount, history on both accounts, adding a newly deployed ERC-20 and seeing its balance, lock and unlock (wrong passphrase refused), showing the backup phrase, importing that phrase in a second browser (same addresses), a second wallet and switching back, phone layout, removing the wallet from the device.

**Not tested from here:** the public test networks (Sepolia, Amoy, Arbitrum Sepolia, Solana devnet, TRON Nile, Bitcoin testnet) and mainnet. This build machine can't reach public blockchain RPCs, so these are configured but unproven. Test them before telling payers they work: get test coins from each chain's faucet and repeat the browser flow above.

## Security model

- **Keys stay in the browser.** The recovery phrase is made and used in a dedicated Web Worker (`wallet-core/src/wdk/crypto.worker.ts`) that only receives signing requests and returns signed results. The page itself never holds a private key.
- **Never unencrypted at rest.** The phrase is stored only as AES-256-GCM ciphertext in IndexedDB (`wallet-core/src/secrets/vault.ts`); the key comes from the passphrase (PBKDF2, 600k rounds, random salt per wallet). Wrong passphrase = authentication failure, nothing decrypted.
- **Nothing to the DIRACO backend.** No wallet code talks to the DIRACO API. The server only tells the page which networks to offer and an opaque per-user key (a hash) for the browser database name. Balances and transactions go straight from the browser to the chain's RPC/indexer.
- **Environments separated.** Each network mode (local, testnet, mainnet) has its own browser database (`diraco-wallet:<mode>:<user>`), its own chain list, RPC URLs and contract addresses. A wallet made on testnet does not exist in mainnet and vice versa; mainnet isn't even offered unless the server sets `WALLET_MAINNET_ENABLED=true`.
- **Shared computer.** "Remove from this device" deletes the encrypted wallet from the browser. Without the recovery phrase it can't be restored.
- **Content Security Policy.** The page connects to the RPC hosts of the active networks. If you add a CSP, allow those hosts in `connect-src`.

What the payer is told in the wallet: DIRACO can't recover a lost phrase or passphrase, and nobody from DIRACO will ever ask for the phrase.

## Architecture

```
src/lib/wallet-core/        vendored wallet engine (from wdk-wallet-web, MIT) – no Svelte, no DIRACO code
  src/wdk/                  the only place that imports @tetherto/wdk-*; runs inside a Web Worker
  src/wallet/engine.ts      wallets, accounts, assets, unlock, balances, send
  src/wdk/defi.ts           swap (Uniswap v3) and earn (Aave v3); runs inside the worker too
  src/secrets/vault.ts      AES-GCM vault for the phrase
src/lib/wallet/             DIRACO host layer
  networks.ts               local / testnet / mainnet chain lists, RPCs, token contracts, explorers
  history/                  independent indexer adapters (not WDK):
    evm.ts                    eth_getLogs (tokens) + Blockscout-style txlist (native coins)
    solana.ts                 getSignaturesForAddress + getTransaction
    tron.ts                   TronGrid v1 API, or eth_getLogs over TRON JSON-RPC
    electrum.ts               Electrum protocol over WebSocket (scripthash history)
  tokens.ts                 reads symbol/decimals of a contract from the chain
  payment.ts                address checks, amounts, payment-request URIs (build + parse)
  qr.ts                     QR code SVG, decode from image, camera scan
  storage.ts, unlock.ts     IndexedDB storage, passphrase unlock
  client.ts                 WalletController: what the Svelte screens call
src/lib/components/wallet/  the screens (setup, unlock, send, receive, history, tokens, settings)
src/routes/dashboard/wallet the page (browser-only, signed-in payers)
src/lib/server/wallet.ts    which networks this deployment offers (env)
tools/wallet-devnet/        scripts to run the six local test chains
```

`@tetherto/*` may only be imported in `wallet-core/src/wdk/`, so the signing library can be swapped without touching the screens.

## Configuration

| Variable | Meaning |
|---|---|
| `WALLET_TESTNET` | `false` hides the public test networks (default: shown) |
| `WALLET_DEVNET_FILE` | path to `tools/wallet-devnet/.devnet/devnet.json`; offers the local test chains. Development only |
| `WALLET_BTC_TESTNET_ELECTRUM_WS` | `wss://…` Electrum-over-WebSocket server for Bitcoin testnet; without it Bitcoin is left out on testnet |
| `WALLET_MAINNET_ENABLED` | `true` offers mainnet. **Leave unset** until [Before mainnet](#before-mainnet) is done |
| `WALLET_MAINNET_RPC_ETHEREUM` / `_POLYGON` / `_ARBITRUM` / `_BASE` / `_BNB` / `_SOLANA` / `_TRON` | your own mainnet RPC endpoints (defaults are public endpoints with low rate limits) |
| `WALLET_BTC_MAINNET_ELECTRUM_WS` | Electrum-over-WebSocket server for Bitcoin mainnet |

## Local test chain for Swap and Earn

```bash
cd tools/wallet-defi
npm install
node deploy.mjs              # starts a local chain with Uniswap v3 and Aave v3; leave it running
node deploy.mjs fund 0xYour  # in a second terminal: 10 ETH, 1,000 USDC, 1,000 USDT

# site, from apps/pay
WALLET_DEVNET_FILE=$PWD/tools/wallet-defi/.devnet/devnet.json pnpm build && WALLET_DEVNET_FILE=$PWD/tools/wallet-defi/.devnet/devnet.json node build
pnpm vitest run src/lib/wallet/defi.integration.test.ts   # starts its own chain; skipped without npm install
```

## Local test chains

```bash
cd tools/wallet-devnet
npm install
./start.sh          # 3 Anvil chains, bitcoind regtest + Fulcrum, Solana validator, TRON private net
node setup.mjs      # deploys test USDT/USDC on every chain, writes .devnet/devnet.json
node fund.mjs evm 0xYourAddress           # also: solana, tron, bitcoin, mine
./stop.sh

# site
WALLET_DEVNET_FILE=$PWD/tools/wallet-devnet/.devnet/devnet.json pnpm build && node build
WALLET_DEVNET_FILE=… pnpm vitest run src/lib/wallet/devnet.integration.test.ts
```

Needs Foundry (`anvil`), Nix (bitcoind, Fulcrum, Solana CLI, JDK 8) and java-tron's `FullNode.jar` (GitHub release) at `tools/wallet-devnet/.devnet/FullNode.jar` (or set `TRON_JAR`). The dev keys used to fund wallets are the chains' well-known public test keys; never use them anywhere else. TRON nodes have no CORS, so `start.sh` also starts a small local relay (`cors-relay.mjs`).

## External dependencies

| Package | Licence | Used for |
|---|---|---|
| [wdk-wallet-web](https://github.com/cryptoyasenka/wdk-wallet-web) (vendored in `src/lib/wallet-core`) | MIT | wallet engine, worker, vault; extended for TRON, mutable token list, backup export, error mapping |
| [@tetherto/wdk](https://github.com/tetherto/wdk) 1.0.0-beta.24 and `wdk-wallet`, `wdk-wallet-btc`, `wdk-wallet-evm`, `wdk-wallet-solana`, `wdk-wallet-tron` | Apache-2.0 | key derivation, signing, fee quotes, broadcasting per chain |
| [ethers](https://github.com/ethers-io/ethers.js) 6.17 | MIT | building and reading the Uniswap and Aave calls (already used by WDK) |
| [tronweb](https://github.com/tronprotocol/tronweb) 6.5 | MIT | TRON transactions (via WDK) and TRC-20 reads |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | MIT | QR codes |
| [jsQR](https://github.com/cozmo/jsQR) | Apache-2.0 | reading QR codes from camera/photo |
| [buffer](https://github.com/feross/buffer), [events](https://github.com/browserify/events), [sodium-javascript](https://github.com/sodium-friends/sodium-javascript) | MIT | browser stand-ins for Node modules the WDK packages expect |

Network services the browser talks to (no DIRACO account, no API key in the page): each chain's JSON-RPC endpoint, Blockscout-style explorers for native-coin history on EVM chains, TronGrid for TRON history, and an Electrum-over-WebSocket server for Bitcoin. All are set in `networks.ts` / env and can be replaced with self-hosted nodes.

The WDK packages are **beta**. Pin the versions (the lockfile does) and re-run the devnet tests before upgrading.

[tetherto/wdk-starter-react-native](https://github.com/tetherto/wdk-starter-react-native) and [OneKeyHQ/app-monorepo](https://github.com/OneKeyHQ/app-monorepo) were used as references only; no code is copied from them.

## Not done yet

- **Passkey / Face ID unlock** – only a passphrase for now.
- **Incoming native ETH/POL** on public networks needs a Blockscout-style explorer API for history; balances are fine without it. On the local chains, history shows native-coin sends made from the wallet but not native coins received from outside.
- **TRX received** on the local TRON chain isn't listed in history (the local node has no TronGrid indexer); TRC-20 transfers are. On Nile/mainnet TronGrid lists both.
- **Bitcoin on testnet/mainnet** needs an Electrum-over-WebSocket server; most public Electrum servers only speak TCP/TLS.
- **Fiat values** – balances are shown in the coin only; no price feed.
- **Custom fees** – the network's estimate is used; no "slow / fast" choice.
- **Connecting to other sites (WalletConnect)** – not included. It needs a WalletConnect project ID, and a clear screen for every kind of request a site can make.
- **Swaps on Solana, TRON and Bitcoin, and between networks (bridging)** – not included.
- **NFTs, staking, buying crypto with a card, hardware wallets** – not included.
- **iPhone app** – has its own wallet, built on Trust Wallet's Wallet Core (`apps/ios/README.md`, "Wallet"). The same 12 words give the same Ethereum address in both.
- **Imported wallets** show earlier swaps and deposits as plain transfers: the names are kept in the browser that made them.
- **Network fee on Base** is a little higher than shown, because Base adds a small fee for Ethereum storage.
- **`pnpm dev`** – the wallet's Web Worker doesn't start under the Vite dev server; use `pnpm build && node build` to try the wallet. Everything else works in dev.
- **Public test networks and mainnet** are untested (see above).

## Before mainnet

1. Independent security review of `src/lib/wallet-core` (including `defi.ts`), `src/lib/wallet` and the build (dependencies, worker isolation, CSP, supply chain).
2. Legal advice on offering a self-custodial wallet in each country you serve (e.g. MiCA in the EU, VARA in Dubai, FinCEN guidance in the US); self-custody often has lighter rules than custody, but terms of use, risk warnings and sanctions screening of addresses may still be required. Offering swaps and lending inside the wallet can count as a separate regulated service, so ask about those two by name.
3. Test every chain on its public test network from a real browser.
4. Your own RPC/indexer endpoints with rate limits suited to production.
5. Only then set `WALLET_MAINNET_ENABLED=true`.
