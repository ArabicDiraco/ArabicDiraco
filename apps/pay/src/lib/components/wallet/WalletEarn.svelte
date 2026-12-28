<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import type { Balance, EarnMarket } from '$lib/wallet-core/src/index.js';
  import type { WalletController } from '$lib/wallet/client';
  import { assetKey, chainLabel, earnChains } from '$lib/wallet/networks';
  import { AmountError, fromUnits, toUnits } from '$lib/wallet/payment';
  import { walletError } from '$lib/wallet/messages';
  import TxResult from './TxResult.svelte';

  /** Lend stablecoins through Aave and take them back with interest. Deposits stay in the user's own name. */
  export let ctl: WalletController;
  export let balances: readonly Balance[];
  const dispatch = createEventDispatcher<{ sent: void }>();

  let markets: EarnMarket[] | null = null;
  let down: string[] = [];
  let open: { market: EarnMarket; way: 'in' | 'out' } | null = null;
  let amount = '';
  let all = false;
  let busy = '';
  let error = '';
  let hash = '';
  let units = 0n;

  async function load() {
    const failed: string[] = [];
    const lists = await Promise.all(
      earnChains(ctl.net).map((c) =>
        ctl.earnMarkets(c).catch(() => {
          failed.push(chainLabel(c));
          return [];
        })
      )
    );
    markets = lists.flat();
    down = failed;
  }
  onMount(load);

  const free = (m: EarnMarket) => balances.find((b) => assetKey(b.asset) === assetKey(m.asset) && !b.unavailable)?.amount ?? 0n;
  const apy = (m: EarnMarket) => `${(m.apy * 100).toFixed(2)}%`;
  function start(market: EarnMarket, way: 'in' | 'out') {
    open = { market, way };
    amount = error = hash = '';
    all = false;
  }
  function close() {
    open = null;
    void load();
  }
  function max() {
    if (!open) return;
    all = open.way === 'out';
    amount = fromUnits(all ? open.market.supplied : free(open.market), open.market.asset.decimals).replace(/,/g, '');
  }

  async function go() {
    if (!open) return;
    const { market, way } = open;
    error = '';
    try {
      units = toUnits(amount, market.asset.decimals);
      const have = way === 'in' ? free(market) : market.supplied;
      if (units > have) throw new AmountError(`You have ${fromUnits(have, market.asset.decimals)} ${market.asset.symbol}${way === 'out' ? ' in savings' : ''}.`);
      if (way === 'out' && units > market.available)
        throw new AmountError(`The market can pay out ${fromUnits(market.available, market.asset.decimals, 2)} ${market.asset.symbol} right now, because the rest is lent out. Take out less, or try again later.`);
      if (way === 'in') {
        busy = `Step 1 of 2: allowing exactly ${amount} ${market.asset.symbol}…`;
        await ctl.approve(market.asset, units, 'earn');
        busy = 'Step 2 of 2: depositing…';
        hash = (await ctl.supply(market.asset, units)).hash;
      } else {
        busy = 'Withdrawing…';
        hash = (await ctl.withdraw(market.asset, units, all)).hash;
      }
      dispatch('sent');
    } catch (e) {
      error = walletError(e, market.asset.chain);
    } finally {
      busy = '';
    }
  }
</script>

<section class="bk-panel wl-stack" style="max-width:40rem">
  {#if !open}
    <h2 style="margin:0">Earn</h2>
    <p class="wl-muted">Lend your stablecoins through Aave, an open lending market on the blockchain, and earn interest. You can take them out at any time, as long as the market has enough left to pay out.</p>
    {#if down.length}<p class="alert alert--error" role="alert">Could not reach {down.join(', ')} right now.</p>{/if}
    {#if markets === null}
      <p class="bk-empty">Reading the rates…</p>
    {:else}
      <ul class="bk-list wl-wrap" data-testid="earn-markets">
        {#each markets as m (assetKey(m.asset))}
          <li class="bk-row">
            <span class="bk-coin bk-coin--crypto" class:bk-coin--long={m.asset.symbol.length > 3} aria-hidden="true">{m.asset.symbol.slice(0, 4)}</span>
            <span class="bk-what">
              <b>{m.asset.symbol} · {chainLabel(m.asset.chain)}</b>
              <em>{apy(m)} a year now{m.supplied > 0n ? ` · ${fromUnits(m.supplied, m.asset.decimals, 6)} saved` : ''}</em>
            </span>
            <span class="wl-actions wl-row-actions">
              {#if m.supplied > 0n && m.canWithdraw}<button type="button" class="btn btn--secondary btn--sm" on:click={() => start(m, 'out')}>Withdraw</button>{/if}
              {#if m.canSupply}<button type="button" class="btn btn--sm" on:click={() => start(m, 'in')}>Deposit</button>{/if}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
    <p class="wl-muted">This is not a bank account and no one guarantees the money. The rate changes all the time, and a fault in Aave’s contracts or in the stablecoin itself could mean losing some or all of it. Diraco adds no fee and never holds the coins.</p>
  {:else if hash}
    <h2>{open.way === 'in' ? 'Deposit' : 'Withdrawal'} sent</h2>
    <TxResult {ctl} asset={open.market.asset} {hash} onFinal={() => dispatch('sent')}>
      <dt>Amount</dt><dd>{fromUnits(units, open.market.asset.decimals)} {open.market.asset.symbol}{all ? ', plus the last interest' : ''}</dd>
    </TxResult>
    <div class="wl-actions"><button type="button" class="btn btn--secondary" on:click={close}>Back to Earn</button></div>
  {:else}
    {@const m = open.market}
    <h2>{open.way === 'in' ? 'Deposit' : 'Withdraw'} {m.asset.symbol} · {chainLabel(m.asset.chain)}</h2>
    <form class="wl-stack" on:submit|preventDefault={go}>
      <div class="field">
        <label for="earn-amount">Amount in {m.asset.symbol}</label>
        <div class="wl-actions" style="flex-wrap:nowrap">
          <input id="earn-amount" class="input" inputmode="decimal" bind:value={amount} on:input={() => (all = false)} placeholder="0.00" autocomplete="off" required disabled={!!busy} style="flex:1;min-width:0" />
          <button type="button" class="btn btn--secondary btn--sm" disabled={!!busy} on:click={max}>{open.way === 'in' ? 'Max' : 'All'}</button>
        </div>
        <p class="wl-muted">{open.way === 'in' ? `You have ${fromUnits(free(m), m.asset.decimals)} ${m.asset.symbol}. The rate is ${apy(m)} a year right now.` : `You have ${fromUnits(m.supplied, m.asset.decimals, 6)} ${m.asset.symbol} in savings.`}</p>
      </div>
      {#if open.way === 'in'}<p class="wl-muted">Two transactions are sent: one to allow Aave to take exactly this amount, one to deposit it. You pay the network fee for both in {ctl.net.info[m.asset.chain]?.native.symbol}.</p>{/if}
      {#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
      <div class="wl-actions">
        <button class="btn" disabled={!!busy}>{busy || (open.way === 'in' ? 'Deposit' : 'Withdraw')}</button>
        <button type="button" class="wl-link" disabled={!!busy} on:click={close}>Back</button>
      </div>
    </form>
  {/if}
</section>
