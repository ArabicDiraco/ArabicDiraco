/**
 * Swap and earn against the real Uniswap v3 and Aave v3 contracts on a local chain: real keys, real
 * signatures, real blocks, no mocks. Skipped until `npm install` was run in tools/wallet-defi.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createWalletEngineWithAdapter } from '$lib/wallet-core/src/wallet/engine.js';
import { WdkCoreAdapter } from '$lib/wallet-core/src/wdk/wdk-core.js';
import { MemoryStorage, PassphraseUnlock, SpyCryptoWorker } from '$lib/wallet-core/test/fakes.js';
import type { Asset, SwapQuote, WalletEngine } from '$lib/wallet-core/src/index.js';
import { ApprovalNeededError, InsufficientFundsError, NetworkUnavailableError, NoSwapRouteError, PriceMovedError, UnsupportedAssetError, UnsupportedChainError } from '$lib/wallet-core/src/errors.js';
import { localNetwork, type NetworkDef } from './networks';
import { createHistoryProvider } from './history';

const dir = new URL('../../../tools/wallet-defi/', import.meta.url);
const run = fs.existsSync(new URL('node_modules/@foundry-rs', dir)) ? describe : describe.skip;

run('swap and earn on a local chain', () => {
  let stop = () => {};
  let engine: WalletEngine;
  let net: NetworkDef;
  let me = '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let dev: any;
  let ETH: Asset, USDC: Asset, USDT: Asset;
  // Read past the wallet's provider: it reuses an answer for 250 ms, longer than a block takes here.
  const balance = (a: Asset): Promise<bigint> => (a.token ? dev.erc20(a.token).balanceOf(me) : dev.provider.getBalance(me));
  const quote = (from: Asset, to: Asset, amount: bigint, slippageBps = 50) => engine.quoteSwap({ from, to, amount, slippageBps });
  const receipt = async (hash: string) => (await dev.provider.waitForTransaction(hash, 1, 20_000)).status;

  beforeAll(async () => {
    const tools = await import(/* @vite-ignore */ new URL('deploy.mjs', dir).href);
    const chain = await tools.startAnvil(18545 + (process.pid % 1000));
    stop = chain.stop;
    const devnet = await tools.deployDefi(chain.rpc);
    dev = tools.devTools(devnet);
    net = localNetwork(devnet);
    [ETH, USDC, USDT] = [undefined, 'USDC', 'USDT'].map((s) => net.assets.find((a) => (s ? a.symbol === s : !a.token))!);
    engine = createWalletEngineWithAdapter(new WdkCoreAdapter(), { storage: new MemoryStorage(), crypto: new SpyCryptoWorker(), unlock: new PassphraseUnlock('defi test passphrase') }, { chains: net.chains, assets: net.assets, historyProvider: createHistoryProvider(net) });
    await engine.createWallet();
    await engine.unlock();
    me = await engine.getAddress('ethereum', 0);
    await dev.fund(me);
  }, 90_000);
  afterAll(async () => {
    await engine?.lock();
    stop();
  });

  it('swaps ETH for USDC without an approval, at the quoted price', async () => {
    const before = await balance(USDC);
    const q = await quote(ETH, USDC, 10n ** 18n);
    expect(q.needsApproval).toBe(false);
    expect(q.poolFees).toEqual([500]);
    expect(Number(q.amountOut) / 1e6).toBeGreaterThan(2980);
    expect(Number(q.amountOut) / 1e6).toBeLessThan(3000);
    expect(q.minOut).toBe((q.amountOut * 9950n) / 10000n);
    expect(q.fee).toBeGreaterThan(0n);
    const { hash } = await engine.swap(q);
    expect(await receipt(hash)).toBe(1);
    expect((await balance(USDC)) - before).toBe(q.amountOut);
  }, 30_000);

  it('needs an approval for a token, takes exactly that amount, and leaves nothing approved', async () => {
    const amount = 300_000_000n;
    const q = await quote(USDC, ETH, amount);
    expect(q.needsApproval).toBe(true);
    await expect(engine.swap(q)).rejects.toBeInstanceOf(ApprovalNeededError);
    await engine.approve(USDC, amount, 'swap');
    const router = net.chains.ethereum!.kind === 'evm' ? net.chains.ethereum!.defi!.uniswap!.router : '';
    expect(await dev.erc20(USDC.token).allowance(me, router)).toBe(amount); // not "unlimited"
    const [usdc, eth] = [await balance(USDC), await balance(ETH)];
    const again = await quote(USDC, ETH, amount);
    expect(again.needsApproval).toBe(false);
    const r = await dev.provider.waitForTransaction((await engine.swap(again)).hash, 1, 20_000);
    expect(r.status).toBe(1);
    expect(usdc - (await balance(USDC))).toBe(amount);
    expect((await balance(ETH)) - eth + BigInt(r.gasUsed * r.gasPrice)).toBe(again.amountOut); // paid out as ETH, not WETH
    expect(await dev.erc20(USDC.token).allowance(me, router)).toBe(0n);
  }, 60_000);

  it('routes USDC to USDT through ETH when there is no direct pool', async () => {
    const amount = 100_000_000n;
    const q = await quote(USDC, USDT, amount);
    expect(q.poolFees).toEqual([500, 3000]);
    await engine.approve(USDC, amount, 'swap');
    const before = await balance(USDT);
    expect(await receipt((await engine.swap(q)).hash)).toBe(1);
    expect((await balance(USDT)) - before).toBeGreaterThanOrEqual(q.minOut);
  }, 60_000);

  it('reports how much a large trade moves the price', async () => {
    expect((await quote(ETH, USDC, 10n ** 17n)).priceImpactBps).toBeLessThan(10);
    const big = await quote(ETH, USDC, 200n * 10n ** 18n); // pool holds about 1,000 ETH
    expect(big.priceImpactBps).toBeGreaterThan(1000);
  }, 30_000);

  it('refuses to sign when the price moved past the accepted limit', async () => {
    const q = await quote(ETH, USDC, 10n ** 18n, 10);
    const better = q.minOut;
    await dev.movePrice(30_000); // ETH got dearer: the sale now gives more, still within the 5% guard
    await expect(engine.swap({ ...q, minOut: better * 2n })).rejects.toBeInstanceOf(PriceMovedError);
    const buy = await quote(USDC, ETH, 50_000_000n, 10);
    await engine.approve(USDC, 50_000_000n, 'swap');
    await dev.movePrice(30_000);
    const nonce = await dev.provider.getTransactionCount(me);
    await expect(engine.swap(buy)).rejects.toBeInstanceOf(PriceMovedError);
    expect(await dev.provider.getTransactionCount(me)).toBe(nonce); // nothing was sent
  }, 60_000);

  it('refuses tampered quotes: no minimum, another token, an unknown route, huge slippage', async () => {
    const q: SwapQuote = await quote(ETH, USDC, 10n ** 17n);
    await expect(engine.swap({ ...q, minOut: 0n })).rejects.toBeInstanceOf(PriceMovedError);
    await expect(engine.swap({ ...q, to: USDT })).rejects.toBeInstanceOf(NoSwapRouteError);
    await expect(engine.swap({ ...q, path: '0x' })).rejects.toBeInstanceOf(NoSwapRouteError);
    await expect(quote(ETH, USDC, 10n ** 17n, 5000)).rejects.toBeInstanceOf(PriceMovedError);
  }, 30_000);

  it('says so when there is no market, too little balance, or no DeFi on the chain', async () => {
    const ghost: Asset = { symbol: 'GHOST', chain: 'ethereum', token: '0x00000000000000000000000000000000000000aa', decimals: 18 };
    await expect(quote(ETH, ghost, 10n ** 17n)).rejects.toBeInstanceOf(NoSwapRouteError);
    const q = await quote(ETH, USDC, 50n * 10n ** 18n);
    await expect(engine.swap(q)).rejects.toBeInstanceOf(InsufficientFundsError);
    await expect(engine.getEarnMarkets('polygon')).rejects.toBeInstanceOf(UnsupportedChainError);
  }, 30_000);

  it('deposits USDC, earns interest over time, and withdraws everything', async () => {
    const amount = 500_000_000n;
    const [m] = await engine.getEarnMarkets('ethereum');
    expect(m.asset).toBe(USDC);
    expect(m).toMatchObject({ supplied: 0n, canSupply: true, canWithdraw: true });
    expect(m.available).toBe(300_000_000_000n); // 1,000,000 supplied, 700,000 lent out
    expect(m.apy).toBeGreaterThan(0.005);
    expect(m.apy).toBeLessThan(0.2);

    const before = await balance(USDC);
    await expect(engine.supply(USDC, amount)).rejects.toBeInstanceOf(ApprovalNeededError);
    await engine.approve(USDC, amount, 'earn');
    expect(await receipt((await engine.supply(USDC, amount)).hash)).toBe(1);
    expect(before - (await balance(USDC))).toBe(amount);

    await dev.passTime(365 * 24 * 3600);
    const [later] = await engine.getEarnMarkets('ethereum');
    const gained = Number(later.supplied - amount) / Number(amount);
    expect(gained).toBeGreaterThan(m.apy * 0.9);
    expect(gained).toBeLessThan(m.apy * 1.1);

    expect(await receipt((await engine.withdraw(USDC, 100_000_000n)).hash)).toBe(1);
    expect(await receipt((await engine.withdraw(USDC, later.supplied, true)).hash)).toBe(1);
    expect((await engine.getEarnMarkets('ethereum'))[0].supplied).toBe(0n);
    expect((await balance(USDC)) - before).toBeGreaterThanOrEqual(later.supplied - amount - 2n);
    await expect(engine.approve(USDT, 1n, 'earn')).rejects.toBeInstanceOf(UnsupportedAssetError);
  }, 60_000);

  it('names swaps and deposits in the history, once each', async () => {
    const act = await engine.getActivity();
    const kinds = act.filter((a) => a.kind).map((a) => a.kind);
    expect(kinds.filter((k) => k === 'swap')).toHaveLength(3);
    expect(kinds.filter((k) => k === 'supply')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'withdraw')).toHaveLength(2);
    expect(act.filter((a) => a.kind).every((a) => a.status === 'confirmed')).toBe(true);
    expect(new Set(act.map((a) => a.hash)).size).toBe(act.length);
    expect(act.find((a) => a.kind === 'swap' && a.asset.token && a.bought?.asset.symbol === 'USDT')).toBeTruthy();
  }, 30_000);

  it('gives up on a busy server within seconds and says the network is unreachable', async () => {
    const http = await import('node:http');
    const busy = http.createServer((_q, r) => void r.writeHead(429).end()).listen(0, '127.0.0.1');
    await new Promise((r) => busy.once('listening', r));
    const url = `http://127.0.0.1:${(busy.address() as { port: number }).port}`;
    const cfg = net.chains.ethereum!;
    const other = createWalletEngineWithAdapter(new WdkCoreAdapter(), { storage: new MemoryStorage(), crypto: new SpyCryptoWorker(), unlock: new PassphraseUnlock('busy test passphrase') }, { chains: { ethereum: { ...cfg, rpcUrls: [url] } as typeof cfg }, assets: net.assets });
    await other.createWallet();
    await other.unlock();
    await expect(other.quoteSwap({ from: ETH, to: USDC, amount: 10n ** 17n, slippageBps: 50 })).rejects.toBeInstanceOf(NetworkUnavailableError);
    await other.lock();
    busy.close();
  }, 25_000);
});
