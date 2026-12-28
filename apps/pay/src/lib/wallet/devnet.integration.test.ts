/**
 * Real-chain test of the wallet engine + WDK against the local test chains in
 * tools/wallet-devnet (no mocks: real key derivation, real signing, real broadcast).
 * Skipped unless WALLET_DEVNET_FILE points at a devnet.json (run tools/wallet-devnet/start.sh
 * and setup.mjs first). Local chains only — never a public network.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import { createWalletEngineWithAdapter } from '$lib/wallet-core/src/wallet/engine.js';
import { WdkCoreAdapter } from '$lib/wallet-core/src/wdk/wdk-core.js';
import { MemoryStorage, PassphraseUnlock, SpyCryptoWorker } from '$lib/wallet-core/test/fakes.js';
import type { Asset, ChainId, WalletEngine } from '$lib/wallet-core/src/index.js';
import { InsufficientFundsError } from '$lib/wallet-core/src/errors.js';
import { localNetwork, assetKey, type DevnetFile } from './networks';
import { createHistoryProvider } from './history';

const file = process.env.WALLET_DEVNET_FILE;
const run = file && fs.existsSync(file) ? describe : describe.skip;

run('wallet on local test chains', () => {
  const devnet: Required<DevnetFile> = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : (null as never);
  const net = file ? localNetwork(devnet) : (null as never);
  let engine: WalletEngine;
  const addr = {} as Record<ChainId, string>;
  const addr1 = {} as Record<ChainId, string>;
  const chains: ChainId[] = ['bitcoin', 'ethereum', 'polygon', 'arbitrum', 'solana', 'tron'];

  beforeAll(async () => {
    engine = createWalletEngineWithAdapter(new WdkCoreAdapter(), { storage: new MemoryStorage(), crypto: new SpyCryptoWorker(), unlock: new PassphraseUnlock('devnet test passphrase') }, {
      chains: net.chains,
      assets: net.assets,
      historyProvider: createHistoryProvider(net)
    });
    await engine.createWallet();
    await engine.unlock();
    for (const c of chains) {
      addr[c] = await engine.getAddress(c, 0);
      addr1[c] = await engine.getAddress(c, 1);
    }
    // Fund account 0 on every chain from the local dev keys.
    const tools = '../../../tools/wallet-devnet/';
    const dir = new URL(tools + '.devnet', import.meta.url).pathname;
    const { fundEvm } = await import(/* @vite-ignore */ tools + 'evm.mjs');
    const { fundSolana } = await import(/* @vite-ignore */ tools + 'solana.mjs');
    const { fundTron } = await import(/* @vite-ignore */ tools + 'tron.mjs');
    const { fundBtc } = await import(/* @vite-ignore */ tools + 'btc.mjs');
    await fundEvm(devnet, addr.ethereum);
    await fundSolana(dir, devnet, addr.solana);
    await fundTron(devnet, addr.tron);
    fundBtc(dir, addr.bitcoin, '1');
    await new Promise((r) => setTimeout(r, 3000)); // let Fulcrum index the block
  }, 240_000);

  it('derives the right address format per chain', () => {
    expect(addr.ethereum).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(addr.polygon).toBe(addr.ethereum); // same BIP-44 coin type 60
    expect(addr.bitcoin).toMatch(/^bcrt1q/);
    expect(addr.tron).toMatch(/^T[1-9A-HJ-NP-Za-km-z]{33}$/);
    expect(addr.solana).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
    expect(addr1.ethereum).not.toBe(addr.ethereum);
  });

  it('reads live balances for every asset', async () => {
    const b = await engine.getBalances();
    const by = new Map(b.map((x) => [assetKey(x.asset), x]));
    for (const x of b) expect(x.unavailable, assetKey(x.asset)).toBeUndefined();
    expect(by.get('ethereum:native')!.amount).toBe(10n ** 19n);
    expect(by.get('bitcoin:native')!.amount).toBe(100_000_000n);
    expect(by.get('solana:native')!.amount).toBe(10n * 10n ** 9n);
    expect(by.get('tron:native')!.amount).toBe(1000n * 10n ** 6n);
    for (const c of ['ethereum', 'polygon', 'arbitrum', 'solana', 'tron'] as const)
      for (const t of Object.values(devnet[c].tokens)) expect(by.get(`${c}:${t}`)!.amount, `${c}:${t}`).toBe(1000n * 10n ** 6n);
  }, 120_000);

  const sends: { asset: () => Asset; amount: bigint; label: string }[] = [];
  const pick = (chain: ChainId, sym: string) => () => net.assets.find((a) => a.chain === chain && a.symbol === sym)!;
  for (const [chain, sym, amount] of [
    ['bitcoin', 'BTC', 1_000_000n],
    ['ethereum', 'ETH', 10n ** 17n],
    ['ethereum', 'USDT', 25_000_000n],
    ['polygon', 'USDC', 12_500_000n],
    ['arbitrum', 'USDC', 7_000_000n],
    ['solana', 'SOL', 10n ** 8n],
    ['solana', 'USDC', 3_000_000n],
    ['tron', 'TRX', 5_000_000n],
    ['tron', 'USDT', 4_000_000n]
  ] as const) sends.push({ asset: pick(chain, sym), amount, label: `${sym} on ${chain}` });

  for (const s of sends) {
    it(`quotes a fee and sends ${s.label} to account 1, which then confirms`, async () => {
      const asset = s.asset();
      const intent = { asset, to: addr1[asset.chain], amount: s.amount };
      const quote = await engine.quoteSend(intent);
      expect(quote.fee).toBeGreaterThan(0n);
      const tx = await engine.send(intent);
      expect(tx.hash.length).toBeGreaterThan(20);
      if (asset.chain === 'bitcoin') {
        const { mineBtc } = await import(/* @vite-ignore */ '../../../tools/wallet-devnet/btc.mjs');
        mineBtc(new URL('../../../tools/wallet-devnet/.devnet', import.meta.url).pathname, 1);
      }
      let status = 'pending';
      for (let i = 0; i < 40 && status === 'pending'; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const act = await engine.getActivity(asset);
        status = act.find((a) => a.hash.toLowerCase() === tx.hash.toLowerCase())?.status ?? 'pending';
      }
      expect(status).toBe('confirmed');
    }, 120_000);
  }

  it('account 1 received every send', async () => {
    await engine.setActiveAccount(1);
    const b = await engine.getBalances();
    const amt = (c: ChainId, sym: string) => b.find((x) => x.asset.chain === c && x.asset.symbol === sym)!.amount;
    expect(amt('bitcoin', 'BTC')).toBe(1_000_000n);
    expect(amt('ethereum', 'ETH')).toBe(10n ** 17n);
    expect(amt('ethereum', 'USDT')).toBe(25_000_000n);
    expect(amt('polygon', 'USDC')).toBe(12_500_000n);
    expect(amt('arbitrum', 'USDC')).toBe(7_000_000n);
    expect(amt('solana', 'SOL')).toBe(10n ** 8n);
    expect(amt('solana', 'USDC')).toBe(3_000_000n);
    expect(amt('tron', 'TRX')).toBe(5_000_000n);
    expect(amt('tron', 'USDT')).toBe(4_000_000n);
  }, 120_000);

  it('shows incoming transfers in account 1 history, with confirmations', async () => {
    const act = await engine.getActivity();
    const incoming = act.filter((a) => a.direction === 'in');
    const seen = new Set(incoming.map((a) => assetKey(a.asset)));
    for (const k of ['bitcoin:native', 'solana:native', `ethereum:${devnet.ethereum.tokens.USDT}`, `polygon:${devnet.polygon.tokens.USDC}`, `arbitrum:${devnet.arbitrum.tokens.USDC}`, `solana:${devnet.solana.tokens.USDC}`, `tron:${devnet.tron.tokens.USDT}`])
      expect(seen.has(k), k).toBe(true);
    for (const a of incoming) expect(a.confirmations ?? 0).toBeGreaterThan(0);
    await engine.setActiveAccount(0);
  }, 120_000);

  it('refuses a send larger than the balance with a clear error', async () => {
    const usdt = net.assets.find((a) => a.chain === 'ethereum' && a.symbol === 'USDT')!;
    await expect(engine.send({ asset: usdt, to: addr1.ethereum, amount: 10n ** 15n })).rejects.toBeInstanceOf(InsufficientFundsError);
  }, 60_000);
});
