/**
 * Diraco Pay addition: DeFi, run next to the key (inside the Web Worker in the browser).
 *
 *  - Swap: Uniswap v3 (QuoterV2 for the price, SwapRouter02 for the trade).
 *  - Earn: Aave v3 (supply a token to the lending pool, withdraw it with interest).
 *
 * Safety rules, enforced here and not in the page:
 *  - The page never passes calldata, a contract to call or a receiver. It names tokens and amounts;
 *    this file builds the call, only to the contracts in the chain registry, and the result always
 *    goes to the signing account itself.
 *  - Approvals are for the exact amount of one trade or deposit, never "unlimited".
 *  - A swap is re-priced right before signing. It is refused when the market no longer gives the
 *    agreed minimum, or when that minimum is far below the market (a bad or tampered quote).
 *  - Every swap carries a deadline, so a stuck transaction can't execute hours later.
 */
import { FetchRequest, Interface, JsonRpcProvider, Network, solidityPacked } from "ethers";
import type { Asset, EarnMarket, SwapOrder, SwapQuote, SwapRequest } from "../types.js";
import {
  ApprovalNeededError,
  InsufficientFundsError,
  NetworkUnavailableError,
  NoSwapRouteError,
  PriceMovedError,
  TransactionFailedError,
  UnsupportedAssetError,
} from "../errors.js";
import type { DefiRequest, DefiResult, EvmChainConfig } from "./types.js";

const QUOTER = new Interface([
  "function quoteExactInput(bytes path, uint256 amountIn) returns (uint256 amountOut, uint160[] sqrtPriceX96AfterList, uint32[] initializedTicksCrossedList, uint256 gasEstimate)",
]);
const ROUTER = new Interface([
  "function exactInput((bytes path, address recipient, uint256 amountIn, uint256 amountOutMinimum) params) payable returns (uint256 amountOut)",
  "function unwrapWETH9(uint256 amountMinimum, address recipient) payable",
  "function multicall(uint256 deadline, bytes[] data) payable returns (bytes[])",
]);
const POOL = new Interface([
  "function supply(address asset, uint256 amount, address onBehalfOf, uint16 referralCode)",
  "function withdraw(address asset, uint256 amount, address to) returns (uint256)",
  "function getReserveData(address asset) view returns ((uint256 configuration, uint128 liquidityIndex, uint128 currentLiquidityRate, uint128 variableBorrowIndex, uint128 currentVariableBorrowRate, uint128 currentStableBorrowRate, uint40 lastUpdateTimestamp, uint16 id, address aTokenAddress, address stableDebtTokenAddress, address variableDebtTokenAddress, address interestRateStrategyAddress, uint128 accruedToTreasury, uint128 unbacked, uint128 isolationModeTotalDebt))",
]);
const ERC20 = new Interface(["function balanceOf(address) view returns (uint256)"]);

const FEES = [100, 500, 3000, 10000] as const; // Uniswap v3 pool fee tiers, in 1/1,000,000
const HOP_FEES = [500, 3000] as const; // tiers tried on each leg of a route through the wrapped coin
/** SwapRouter02's marker for "keep the output in the router" (then unwrapped to the native coin). */
const ROUTER_ITSELF = "0x0000000000000000000000000000000000000002";
const DEADLINE_SECONDS = 600;
const MAX_UINT = (1n << 256n) - 1n;
/** The most slippage this wallet signs for: 5%. */
const MAX_SLIPPAGE_BPS = 500n;
const SECONDS_PER_YEAR = 31_536_000;
/** Mainnet USDT refuses to change a non-zero allowance; it must be set to 0 first. */
const USDT_MAINNET = "0xdac17f958d2ee523a2206206994597c13d831ec7";

/** The part of WDK's EVM account used here. */
export interface EvmAccount {
  getAddress(): Promise<string>;
  getBalance(): Promise<bigint>;
  getTokenBalance(token: string): Promise<bigint>;
  getAllowance(token: string, spender: string): Promise<bigint>;
  approve(o: { token: string; spender: string; amount: bigint }): Promise<{ hash: string }>;
  quoteSendTransaction(tx: EvmCall): Promise<{ fee: bigint }>;
  sendTransaction(tx: EvmCall): Promise<{ hash: string }>;
}
interface EvmCall {
  to: string;
  value: bigint;
  data: string;
  gasLimit?: bigint;
}

const code = (e: unknown) => (e as { code?: string } | null)?.code;
const same = (a?: string, b?: string) => a?.toLowerCase() === b?.toLowerCase();

export class EvmDefi {
  readonly #cfg: EvmChainConfig;
  readonly #rpc: JsonRpcProvider;

  constructor(cfg: EvmChainConfig) {
    this.#cfg = cfg;
    const net = Network.from(cfg.chainId);
    // ethers retries a busy server for 5 minutes by default; tell the user much sooner.
    const url = new FetchRequest(cfg.rpcUrls[0]!);
    url.timeout = 15_000;
    url.setThrottleParams({ maxAttempts: 5 }); // the pauses double each time; five tries is about 8 seconds at most
    this.#rpc = new JsonRpcProvider(url, net, { staticNetwork: net, batchMaxCount: 1 });
    this.#rpc.pollingInterval = 1500;
  }

  dispose(): void {
    this.#rpc.destroy();
  }

  async run(account: EvmAccount, req: DefiRequest): Promise<DefiResult> {
    switch (req.op) {
      case "quoteSwap":
        return { op: req.op, quote: await this.#quoteSwap(account, req.request) };
      case "swap":
        return { op: req.op, hash: await this.#swap(account, req.order) };
      case "approve":
        return { op: req.op, hash: await this.#approve(account, req.asset, req.amount, req.use) };
      case "earnMarkets":
        return { op: req.op, markets: await this.#earnMarkets(account) };
      case "supply":
        return { op: req.op, hash: await this.#supply(account, req.asset, req.amount) };
      case "withdraw":
        return { op: req.op, hash: await this.#withdraw(account, req.asset, req.amount) };
    }
  }

  /* ---- swap (Uniswap v3) ------------------------------------------------ */

  get #uniswap() {
    const u = this.#cfg.defi?.uniswap;
    if (!u) throw new UnsupportedAssetError(`swaps on ${this.#cfg.chain}`);
    return u;
  }

  /** The ERC-20 a pool holds for this asset: the token itself, or the wrapped native coin. */
  #poolToken(a: Asset): string {
    if (a.chain !== this.#cfg.chain) throw new UnsupportedAssetError(a.symbol);
    return a.token ?? this.#uniswap.wrappedNative;
  }

  async #priceOf(path: string, amount: bigint): Promise<{ out: bigint; gas: bigint }> {
    const data = QUOTER.encodeFunctionData("quoteExactInput", [path, amount]);
    const raw = await this.#rpc.call({ to: this.#uniswap.quoter, data });
    const r = QUOTER.decodeFunctionResult("quoteExactInput", raw);
    return { out: r.amountOut as bigint, gas: r.gasEstimate as bigint };
  }

  async #quoteSwap(account: EvmAccount, r: SwapRequest): Promise<SwapQuote> {
    const from = this.#poolToken(r.from);
    const to = this.#poolToken(r.to);
    if (same(from, to) || r.amount <= 0n) throw new NoSwapRouteError();
    const slippage = BigInt(r.slippageBps);
    if (slippage < 0n || slippage > MAX_SLIPPAGE_BPS) throw new PriceMovedError();
    const mid = this.#uniswap.wrappedNative;

    const routes: { path: string; fees: number[] }[] = FEES.map((f) => ({ path: solidityPacked(["address", "uint24", "address"], [from, f, to]), fees: [f] }));
    if (!same(from, mid) && !same(to, mid)) {
      for (const a of HOP_FEES)
        for (const b of HOP_FEES)
          routes.push({ path: solidityPacked(["address", "uint24", "address", "uint24", "address"], [from, a, mid, b, to]), fees: [a, b] });
    }
    // A missing or empty pool reverts (CALL_EXCEPTION): that route is just not available.
    // Anything else means the network did not answer, which must not look like "no route".
    let unreachable = false;
    const priced = await Promise.all(
      routes.map(async (route) => {
        try {
          return { ...route, ...(await this.#priceOf(route.path, r.amount)) };
        } catch (e) {
          if (code(e) !== "CALL_EXCEPTION") unreachable = true;
          return null;
        }
      }),
    );
    const best = priced.reduce((a, b) => (b && b.out > (a?.out ?? 0n) ? b : a), null);
    if (!best) throw unreachable ? new NetworkUnavailableError() : new NoSwapRouteError();

    const minOut = (best.out * (10_000n - slippage)) / 10_000n;
    const needsApproval = r.from.token ? (await account.getAllowance(r.from.token, this.#uniswap.router)) < r.amount : false;
    const order: SwapOrder = { from: r.from, to: r.to, amount: r.amount, minOut, path: best.path };
    return {
      ...order,
      amountOut: best.out,
      poolFees: best.fees,
      priceImpactBps: await this.#impact(best.path, r.amount, best.out),
      needsApproval,
      fee: await this.#swapFee(account, order, needsApproval, best.gas),
    };
  }

  /** How much worse this trade's price is than a 1000× smaller one on the same route. */
  async #impact(path: string, amount: bigint, out: bigint): Promise<number | null> {
    const small = amount / 1000n;
    if (small === 0n) return null;
    const ref = await this.#priceOf(path, small).catch(() => null);
    if (!ref || ref.out < 1000n) return null; // too few digits to compare honestly
    const fair = (ref.out * amount) / small;
    return fair <= out ? 0 : Number(((fair - out) * 10_000n) / fair);
  }

  async #swapFee(account: EvmAccount, order: SwapOrder, needsApproval: boolean, gas: bigint): Promise<bigint> {
    if (!needsApproval) {
      try {
        return (await account.quoteSendTransaction(await this.#swapCall(account, order))).fee;
      } catch {
        /* e.g. amount + fee is over the balance: fall through to the estimate */
      }
    }
    const { maxFeePerGas, gasPrice } = await this.#rpc.getFeeData();
    return (gas + 100_000n + (needsApproval ? 60_000n : 0n)) * (maxFeePerGas ?? gasPrice ?? 0n);
  }

  async #swapCall(account: EvmAccount, o: SwapOrder): Promise<EvmCall> {
    const me = await account.getAddress();
    const toNative = !o.to.token;
    const calls = [
      ROUTER.encodeFunctionData("exactInput", [
        { path: o.path, recipient: toNative ? ROUTER_ITSELF : me, amountIn: o.amount, amountOutMinimum: o.minOut },
      ]),
    ];
    if (toNative) calls.push(ROUTER.encodeFunctionData("unwrapWETH9", [o.minOut, me]));
    const latest = await this.#rpc.getBlock("latest");
    if (!latest) throw new NetworkUnavailableError();
    return {
      to: this.#uniswap.router,
      value: o.from.token ? 0n : o.amount,
      data: ROUTER.encodeFunctionData("multicall", [latest.timestamp + DEADLINE_SECONDS, calls]),
    };
  }

  async #swap(account: EvmAccount, o: SwapOrder): Promise<string> {
    this.#checkPath(o);
    await this.#covers(account, o.from, o.amount);
    if (o.from.token && (await account.getAllowance(o.from.token, this.#uniswap.router)) < o.amount) throw new ApprovalNeededError();
    const now = await this.#priceOf(o.path, o.amount).catch((e) => {
      throw code(e) === "CALL_EXCEPTION" ? new PriceMovedError() : new NetworkUnavailableError();
    });
    if (now.out < o.minOut || o.minOut < (now.out * (10_000n - MAX_SLIPPAGE_BPS)) / 10_000n) throw new PriceMovedError();
    return this.#sendCall(account, await this.#swapCall(account, o));
  }

  /** The route must start at the token being sold and end at the one the user chose to buy. */
  #checkPath(o: SwapOrder): void {
    const hex = o.path.replace(/^0x/, "");
    const hops = (hex.length - 40) / 46;
    if (!/^[0-9a-f]+$/i.test(hex) || !Number.isInteger(hops) || hops < 1 || hops > 2) throw new NoSwapRouteError();
    if (!same("0x" + hex.slice(0, 40), this.#poolToken(o.from)) || !same("0x" + hex.slice(-40), this.#poolToken(o.to))) throw new NoSwapRouteError();
    if (hops === 2 && !same("0x" + hex.slice(46, 86), this.#uniswap.wrappedNative)) throw new NoSwapRouteError();
  }

  /* ---- earn (Aave v3) --------------------------------------------------- */

  get #aave() {
    const a = this.#cfg.defi?.aave;
    if (!a) throw new UnsupportedAssetError(`earning on ${this.#cfg.chain}`);
    return a;
  }

  #earnToken(asset: Asset): string {
    const known = this.#aave.assets.find((a) => a.chain === asset.chain && same(a.token, asset.token));
    if (!known?.token) throw new UnsupportedAssetError(asset.symbol);
    return known.token;
  }

  async #earnMarkets(account: EvmAccount): Promise<EarnMarket[]> {
    const me = await account.getAddress();
    return Promise.all(
      this.#aave.assets.map(async (asset): Promise<EarnMarket> => {
        const raw = await this.#rpc.call({ to: this.#aave.pool, data: POOL.encodeFunctionData("getReserveData", [asset.token]) });
        const d = POOL.decodeFunctionResult("getReserveData", raw)[0];
        const aToken = d.aTokenAddress as string;
        const balanceOf = async (token: string, who: string) =>
          ERC20.decodeFunctionResult("balanceOf", await this.#rpc.call({ to: token, data: ERC20.encodeFunctionData("balanceOf", [who]) }))[0] as bigint;
        const [supplied, available] = await Promise.all([balanceOf(aToken, me), balanceOf(asset.token!, aToken)]);
        const cfg = d.configuration as bigint;
        const flag = (bit: bigint) => ((cfg >> bit) & 1n) === 1n;
        const yearly = Number(d.currentLiquidityRate as bigint) / 1e27;
        return {
          asset,
          supplied,
          available,
          apy: (1 + yearly / SECONDS_PER_YEAR) ** SECONDS_PER_YEAR - 1,
          canSupply: flag(56n) && !flag(57n) && !flag(60n), // active, not frozen, not paused
          canWithdraw: flag(56n) && !flag(60n),
        };
      }),
    );
  }

  async #supply(account: EvmAccount, asset: Asset, amount: bigint): Promise<string> {
    const token = this.#earnToken(asset);
    await this.#covers(account, asset, amount);
    if ((await account.getAllowance(token, this.#aave.pool)) < amount) throw new ApprovalNeededError();
    const me = await account.getAddress();
    return this.#sendCall(account, { to: this.#aave.pool, value: 0n, data: POOL.encodeFunctionData("supply", [token, amount, me, 0]) });
  }

  /** `"all"` also takes the interest that arrives between now and the block. */
  async #withdraw(account: EvmAccount, asset: Asset, amount: bigint | "all"): Promise<string> {
    const token = this.#earnToken(asset);
    const me = await account.getAddress();
    return this.#sendCall(account, { to: this.#aave.pool, value: 0n, data: POOL.encodeFunctionData("withdraw", [token, amount === "all" ? MAX_UINT : amount, me]) });
  }

  /* ---- shared ----------------------------------------------------------- */

  /** Allow the swap router or the lending pool to take exactly `amount`; resolves once it is mined. */
  async #approve(account: EvmAccount, asset: Asset, amount: bigint, use: "swap" | "earn"): Promise<string> {
    if (!asset.token || amount <= 0n) throw new UnsupportedAssetError(asset.symbol);
    const token = use === "earn" ? this.#earnToken(asset) : this.#poolToken(asset);
    const spender = use === "earn" ? this.#aave.pool : this.#uniswap.router;
    await this.#covers(account, asset, amount);
    if (this.#cfg.chainId === 1 && same(token, USDT_MAINNET) && (await account.getAllowance(token, spender)) > 0n) {
      await this.#mined((await account.approve({ token, spender, amount: 0n })).hash);
      await this.#until(async () => (await account.getAllowance(token, spender)) === 0n);
    }
    const { hash } = await account.approve({ token, spender, amount });
    await this.#mined(hash);
    // Public RPCs are many machines; wait until the one that answers us has seen the approval.
    await this.#until(async () => (await account.getAllowance(token, spender)) >= amount);
    return hash;
  }

  async #covers(account: EvmAccount, asset: Asset, amount: bigint): Promise<void> {
    if (amount <= 0n) throw new InsufficientFundsError();
    const have = asset.token ? await account.getTokenBalance(asset.token) : await account.getBalance();
    if (have < amount) throw new InsufficientFundsError();
  }

  async #mined(hash: string): Promise<void> {
    const receipt = await this.#rpc.waitForTransaction(hash, 1, 180_000);
    if (receipt?.status === 0) throw new TransactionFailedError();
  }

  async #until(ok: () => Promise<boolean>): Promise<void> {
    for (let i = 0; i < 20; i++) {
      if (await ok()) return;
      await new Promise((r) => setTimeout(r, 1500));
    }
    throw new NetworkUnavailableError();
  }

  /** Send with 25% spare gas: pool state can change between the estimate and the block. */
  async #sendCall(account: EvmAccount, call: EvmCall): Promise<string> {
    const from = await account.getAddress();
    const gas = await this.#rpc.estimateGas({ from, ...call });
    return (await account.sendTransaction({ ...call, gasLimit: (gas * 125n) / 100n })).hash;
  }
}
