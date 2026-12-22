/**
 * Diraco Pay: the engine side of swap and earn (what reaches the signer, what the history keeps).
 * The contracts themselves are tested in src/lib/wallet/defi.integration.test.ts.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createWalletEngineWithAdapter } from "../src/wallet/engine.js";
import { ApprovalNeededError, NoSwapRouteError, PriceMovedError, TransactionFailedError, WalletLockedError } from "../src/errors.js";
import { rehydrateError, serializeError } from "../src/wdk/worker-protocol.js";
import type { ActivityItem, Asset, SwapQuote, WalletEngine } from "../src/types.js";
import { FakeWdkAdapter, MemoryStorage, PassphraseUnlock, SpyCryptoWorker } from "./fakes.js";

const ETH: Asset = { symbol: "ETH", chain: "ethereum", decimals: 18 };
const USDC: Asset = { symbol: "USDC", chain: "ethereum", token: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 };
const quote: SwapQuote = { from: USDC, to: ETH, amount: 5_000_000n, minOut: 99n, path: "0xaa", amountOut: 100n, poolFees: [500], priceImpactBps: 1, needsApproval: false, fee: 1n };

describe("swap and earn in the engine", () => {
  let adapter: FakeWdkAdapter;
  let engine: WalletEngine;
  let indexed: ActivityItem[];

  beforeEach(async () => {
    adapter = new FakeWdkAdapter();
    indexed = [];
    engine = createWalletEngineWithAdapter(
      adapter,
      { storage: new MemoryStorage(), crypto: new SpyCryptoWorker(), unlock: new PassphraseUnlock("correct horse") },
      { assets: [ETH, USDC], historyProvider: { getTransactionHistory: async (_c, _a, token) => indexed.filter((i) => i.asset.token === token) } },
    );
    await engine.createWallet();
  });

  it("does nothing while locked", async () => {
    await expect(engine.swap(quote)).rejects.toBeInstanceOf(WalletLockedError);
    await expect(engine.supply(USDC, 1n)).rejects.toBeInstanceOf(WalletLockedError);
    await expect(engine.getEarnMarkets("ethereum")).rejects.toBeInstanceOf(WalletLockedError);
  });

  it("signs from the active account and passes on only the order itself", async () => {
    await engine.unlock();
    await engine.setActiveAccount(2);
    await engine.swap(quote);
    const { from, to, amount, minOut, path } = quote;
    expect(adapter.signers[0]!.defiCalls).toEqual([{ chain: "ethereum", accountIndex: 2, request: { op: "swap", order: { from, to, amount, minOut, path } } }]);
  });

  it("keeps a swap as one swap when the indexer reports it as two token transfers", async () => {
    await engine.unlock();
    const { hash } = await engine.swap(quote);
    const base = { hash: hash.toUpperCase().replace("0X", "0x"), timestamp: Date.now(), status: "confirmed" as const, confirmations: 7 };
    indexed = [
      { ...base, asset: USDC, amount: 5_000_000n, direction: "out" },
      { ...base, asset: ETH, amount: 100n, direction: "in" },
    ];
    const act = await engine.getActivity();
    expect(act).toHaveLength(1);
    expect(act[0]).toMatchObject({ kind: "swap", asset: USDC, status: "confirmed", confirmations: 7, bought: { asset: ETH, amount: 99n } });
  });

  it("remembers deposits and withdrawals, and leaves approvals out of the history", async () => {
    await engine.unlock();
    await engine.approve(USDC, 5n, "earn");
    await engine.supply(USDC, 5n);
    await engine.withdraw(USDC, 6n, true);
    expect((await engine.getActivity()).map((a) => [a.kind, a.direction, a.amount]).sort()).toEqual([["supply", "out", 5n], ["withdraw", "in", 6n]]);
    expect(adapter.signers[0]!.defiCalls.at(-1)!.request).toEqual({ op: "withdraw", asset: USDC, amount: "all" });
  });

  it("keeps the DeFi errors recognisable across the worker edge", () => {
    for (const E of [NoSwapRouteError, PriceMovedError, ApprovalNeededError, TransactionFailedError]) {
      const back = rehydrateError(serializeError(new E()));
      expect(back).toBeInstanceOf(E);
      expect(back.message).toBe(new E().message);
    }
  });
});
