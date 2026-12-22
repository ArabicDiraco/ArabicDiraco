<script lang="ts">
  import { createEventDispatcher, onDestroy } from 'svelte';
  import type { Asset, Balance, ChainId, SwapQuote } from '$lib/wallet-core/src/index.js';
  import type { WalletController } from '$lib/wallet/client';
  import { assetKey, chainLabel, swapChains } from '$lib/wallet/networks';
  import { AmountError, fromUnits, toUnits } from '$lib/wallet/payment';
  import { walletError } from '$lib/wallet/messages';
  import TxResult from './TxResult.svelte';

  /**
   * Swap one coin for another on the same network, through Uniswap's own contracts. The signing worker
   * builds the trade, allows only the exact amount, and refuses to sign below the shown minimum.
   */
  export let ctl: WalletController;
  export let balances: readonly Balance[];
  const dispatch = createEventDispatcher<{ sent: void }>();
  const BIG_IMPACT = 300; // 3%

  const chains = swapChains(ctl.net);
  let chain: ChainId = chains[0];
  $: assets = ctl.assets().filter((a) => a.chain === chain);
  let fromKey = '';
  let toKey = '';
  $: if (!assets.some((a) => assetKey(a) === fromKey)) fromKey = assets[0] ? assetKey(assets[0]) : '';
  $: if (toKey === fromKey || !assets.some((a) => assetKey(a) === toKey)) toKey = assetKey(assets.find((a) => assetKey(a) !== fromKey) ?? assets[0]);
  $: from = assets.find((a) => assetKey(a) === fromKey) as Asset;
  $: to = assets.find((a) => assetKey(a) === toKey) as Asset;
  $: bal = balances.find((b) => assetKey(b.asset) === fromKey);
  $: native = ctl.net.info[chain]!.native;
  $: nativeBal = balances.find((b) => b.asset.chain === chain && !b.asset.token);

  let amount = '';
  let slippage = 50;
  let step: 'form' | 'review' | 'done' = 'form';
  let quote: SwapQuote | null = null;
  let busy: '' | 'price' | 'allow' | 'swap' = '';
  let error = '';
  let agreed = false;
  let hash = '';

  async function price() {
    const units = toUnits(amount, from.decimals);
    if (bal && !bal.unavailable && units > bal.amount) throw new AmountError(`You have ${fromUnits(bal.amount, from.decimals)} ${from.symbol}.`);
    const q = await ctl.quoteSwap(from, to, units, slippage);
    if (nativeBal && !nativeBal.unavailable && q.fee + (from.token ? 0n : units) > nativeBal.amount)
      throw new AmountError(`Not enough ${native.symbol} for the network fee. Keep about ${fromUnits(q.fee, native.decimals, 6)} ${native.symbol} for it.`);
    quote = q;
  }

  async function run(what: typeof busy, fn: () => Promise<void>) {
    error = '';
    busy = what;
    try {
      await fn();
    } catch (e) {
      error = walletError(e, chain);
      // After a price change, show the new price straight away.
      if (e instanceof Error && e.name === 'PriceMovedError' && step === 'review') await price().catch(() => {});
    } finally {
      busy = '';
    }
  }
  const review = () => run('price', async () => (await price(), (agreed = false), void (step = 'review')));
  const allow = () => run('allow', async () => (await ctl.approve(from, quote!.amount, 'swap'), await price()));
  const swap = () =>
    run('swap', async () => {
      hash = (await ctl.swap(quote!)).hash;
      step = 'done';
      dispatch('sent');
    });

  // Keep the price fresh while the user reads it.
  const timer = setInterval(() => step === 'review' && !busy && document.visibilityState === 'visible' && void price().catch(() => {}), 15_000);
  onDestroy(() => clearInterval(timer));

  function flip() {
    [fromKey, toKey] = [toKey, fromKey];
    amount = '';
  }
  function reset() {
    step = 'form';
    amount = hash = '';
    quote = null;
  }
  const max = () => bal && (amount = fromUnits(bal.amount, from.decimals).replace(/,/g, ''));
  $: bigImpact = (quote?.priceImpactBps ?? 0) >= BIG_IMPACT;
  $: rate = quote ? (Number(quote.amountOut) / 10 ** quote.to.decimals) / (Number(quote.amount) / 10 ** quote.from.decimals) : 0;
  const pct = (bps: number) => `${(bps / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
</script>

<section class="bk-panel wl-stack" style="max-width:40rem">
  {#if step === 'form'}
    <h2>Swap</h2>
    <form class="wl-stack" on:submit|preventDefault={review}>
      <div class="field">
        <label for="swap-chain">Network</label>
        <select id="swap-chain" class="input" bind:value={chain} on:change={() => (amount = '')}>
          {#each chains as c}<option value={c}>{chainLabel(c)}</option>{/each}
        </select>
      </div>
      <div class="bk-row2">
        <div class="field">
          <label for="swap-from">You pay</label>
          <select id="swap-from" class="input" bind:value={fromKey}>{#each assets as a}<option value={assetKey(a)}>{a.symbol}</option>{/each}</select>
        </div>
        <div class="field">
          <label for="swap-to">You get</label>
          <select id="swap-to" class="input" bind:value={toKey}>{#each assets.filter((a) => assetKey(a) !== fromKey) as a}<option value={assetKey(a)}>{a.symbol}</option>{/each}</select>
        </div>
      </div>
      <div class="field">
        <label for="swap-amount">Amount in {from.symbol}</label>
        <div class="wl-actions" style="flex-wrap:nowrap">
          <input id="swap-amount" class="input" inputmode="decimal" bind:value={amount} placeholder="0.00" autocomplete="off" required style="flex:1;min-width:0" />
          {#if from.token && bal && !bal.unavailable}<button type="button" class="btn btn--secondary btn--sm" on:click={max}>Max</button>{/if}
        </div>
        {#if bal && !bal.unavailable}<p class="wl-muted">You have {fromUnits(bal.amount, from.decimals, 8)} {from.symbol}. <button type="button" class="wl-link" on:click={flip}>Switch direction</button></p>{/if}
      </div>
      <div class="field">
        <label for="swap-slip">Accept a price change of up to</label>
        <select id="swap-slip" class="input" bind:value={slippage}>
          {#each [10, 50, 100, 300] as s}<option value={s}>{pct(s)}{s === 50 ? ' (normal)' : ''}</option>{/each}
        </select>
      </div>
      {#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
      <button class="btn" disabled={!!busy}>{busy ? 'Getting the price…' : 'See price'}</button>
      <p class="wl-muted">Swaps go straight from your wallet to Uniswap, an open market on the blockchain. Diraco adds no fee and never holds the coins.</p>
    </form>
  {:else if step === 'review' && quote}
    <h2>Check your swap</h2>
    <dl class="bk-kv">
      <dt>You pay</dt><dd>{fromUnits(quote.amount, quote.from.decimals)} {quote.from.symbol}</dd>
      <dt>You get about</dt><dd data-testid="swap-out">{fromUnits(quote.amountOut, quote.to.decimals, 8)} {quote.to.symbol}</dd>
      <dt>At least</dt><dd>{fromUnits(quote.minOut, quote.to.decimals, 8)} {quote.to.symbol}, or nothing is swapped</dd>
      <dt>Price</dt><dd>1 {quote.from.symbol} = {rate.toLocaleString('en-US', { maximumSignificantDigits: 7 })} {quote.to.symbol}</dd>
      <dt>Market fee</dt><dd>{pct(quote.poolFees.reduce((a, b) => a + b, 0) / 100)}, already in the price</dd>
      <dt>Price effect</dt><dd>{quote.priceImpactBps === null ? 'not measurable for this amount' : quote.priceImpactBps < 1 ? 'less than 0.01%' : pct(quote.priceImpactBps)}</dd>
      <dt>Network fee</dt><dd>about {fromUnits(quote.fee, native.decimals, 8)} {native.symbol}</dd>
      <dt>Network</dt><dd>{chainLabel(chain)}{ctl.net.realMoney ? '' : ' (test)'}</dd>
    </dl>
    {#if bigImpact}
      <label class="alert alert--error" style="display:flex;gap:.625rem;align-items:start">
        <input type="checkbox" bind:checked={agreed} style="margin-top:.2rem" />
        <span>This trade is large for this market: you lose about {pct(quote.priceImpactBps ?? 0)} compared with a small trade. I want to swap anyway.</span>
      </label>
    {/if}
    {#if quote.needsApproval}
      <p class="wl-muted">Two steps: first you allow Uniswap to take exactly {fromUnits(quote.amount, quote.from.decimals)} {quote.from.symbol}, then you swap. Each step is a transaction with a network fee.</p>
    {:else}
      <p class="wl-muted">Swaps cannot be reversed.</p>
    {/if}
    {#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
    <div class="wl-actions">
      {#if quote.needsApproval}
        <button type="button" class="btn" disabled={!!busy || (bigImpact && !agreed)} on:click={allow}>{busy === 'allow' ? 'Waiting for the network…' : `Allow ${fromUnits(quote.amount, quote.from.decimals)} ${quote.from.symbol}`}</button>
      {:else}
        <button type="button" class="btn" disabled={!!busy || (bigImpact && !agreed)} on:click={swap}>{busy === 'swap' ? 'Signing and sending…' : 'Swap now'}</button>
      {/if}
      <button type="button" class="wl-link" disabled={!!busy} on:click={() => ((step = 'form'), (error = ''))}>Back</button>
    </div>
  {:else if quote}
    <h2>Swap sent</h2>
    <TxResult {ctl} asset={quote.from} {hash} onFinal={() => dispatch('sent')}>
      <dt>Paid</dt><dd>{fromUnits(quote.amount, quote.from.decimals)} {quote.from.symbol}</dd>
      <dt>For</dt><dd>at least {fromUnits(quote.minOut, quote.to.decimals, 8)} {quote.to.symbol}</dd>
    </TxResult>
    <div class="wl-actions"><button type="button" class="btn btn--secondary" on:click={reset}>New swap</button></div>
  {/if}
</section>
