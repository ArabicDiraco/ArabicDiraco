<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { enhance } from '$app/forms';
  import { invalidate } from '$app/navigation';
  import SeoHead from '$components/common/SeoHead.svelte';
  import AssetMark from '$components/markets/AssetMark.svelte';
  import PracticeGate from '$components/invest/PracticeGate.svelte';
  import { cancelOrder, moveMoney, openAccount, viewAccount } from '$lib/invest/deviceAccount';
  import { changeDevice, deviceAccount, forgetDevice, watchDevice } from '$lib/invest/deviceStore';
  import { formatPercent, formatPrice, trend } from '$lib/markets/format';
  import { money, orderKind, orderStatus, shareCount, shares, when } from '$lib/invest/format';
  import type { BrokerageActivityLine, BrokerageOrder, BrokeragePortfolio } from '@arabicdiraco/sdk';

  export let data;
  export let form: { action?: string; done?: boolean; message?: string; fields?: Record<string, string>; amount?: number; symbol?: string } | null;

  const PRESETS = [1000, 5000, 10000];

  // Without an API the account is kept in this browser. Then nothing is sent, and the page is filled in here.
  $: onDevice = data.access.state === 'device';
  let ready = false;
  let now = 0;
  let deviceForm: typeof form = null;
  let notKept = false;
  let startAgain = false;

  $: view = !onDevice ? data : ready ? viewAccount($deviceAccount ?? openAccount(now), now) : null;
  $: form = onDevice ? deviceForm : form;

  $: portfolio = (view?.portfolio ?? null) as BrokeragePortfolio | null;
  $: openOrders = (view?.openOrders ?? []) as BrokerageOrder[];
  $: recentOrders = (view?.recentOrders ?? []) as BrokerageOrder[];
  $: activity = groupActivity((view?.activity ?? []) as BrokerageActivityLine[]);
  $: base = portfolio?.cash.find((c) => c.currency === portfolio?.account.baseCurrency) ?? portfolio?.cash[0];
  $: cashForm = form && (form.action === 'deposit' || form.action === 'withdraw') ? form : null;
  $: cancelForm = form?.action === 'cancel' ? form : null;
  $: closed = portfolio?.account.status === 'closed';
  $: restricted = portfolio?.account.status === 'restricted';

  /** One row per ledger entry: a trade has a cash line and a shares line. Each line is shown as the ledger has it. */
  function groupActivity(lines: BrokerageActivityLine[]) {
    const entries = new Map<number, { entryNumber: number; description: string; atUtc: string; cash: BrokerageActivityLine['cash'][]; moves: string[] }>();
    for (const a of lines) {
      let e = entries.get(a.entryNumber);
      if (!e) entries.set(a.entryNumber, (e = { entryNumber: a.entryNumber, description: a.description, atUtc: a.atUtc, cash: [], moves: [] }));
      if (a.cash) e.cash.push(a.cash);
      if (a.book === 'securities' && a.quantity != null) e.moves.push(`${a.quantity > 0 ? '+' : ''}${shares(a.quantity)} ${a.symbol ?? ''}`.trim());
    }
    return [...entries.values()];
  }

  let amount = '';
  let busy = '';
  let cancelling = '';

  const done = (f: typeof form) =>
    f?.action === 'deposit'
      ? `Added ${(f.amount ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' })} of practice money.`
      : f?.action === 'withdraw'
        ? `Took out ${(f.amount ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' })} of practice money.`
        : '';

  function moveOnDevice(action: 'deposit' | 'withdraw') {
    const dollars = Number(amount.replace(/[,\s$]/g, ''));
    const cents = Math.round(dollars * 100);
    if (!amount.trim() || !(cents > 0)) {
      deviceForm = { action, message: 'Enter an amount above zero.', fields: { amount: 'Enter an amount above zero.' } };
      return;
    }
    let problem = '';
    notKept = !changeDevice((a) => {
      const moved = moveMoney(a, action === 'deposit' ? cents : -cents);
      if ('account' in moved) return moved.account;
      problem = moved.problem;
      return a;
    });
    deviceForm = problem ? { action, message: problem } : { action, done: true, amount: cents / 100 };
    if (!problem) amount = '';
    now = Date.now();
  }

  function cancelOnDevice(order: BrokerageOrder) {
    notKept = !changeDevice((a) => cancelOrder(a, order.id));
    deviceForm = { action: 'cancel', done: true, symbol: order.symbol };
    now = Date.now();
  }

  function forget() {
    forgetDevice();
    startAgain = false;
    deviceForm = null;
    now = Date.now();
    window.scrollTo({ top: 0 });
  }

  // simulated prices move on their own, and working orders may fill: refresh while the page is in view
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopWatching: (() => void) | undefined;
  onMount(() => {
    if (onDevice) {
      now = Date.now();
      stopWatching = watchDevice();
      ready = true;
    }
    timer = setInterval(() => {
      if (document.visibilityState !== 'visible' || busy || cancelling) return;
      if (onDevice) now = Date.now();
      else invalidate('invest:account');
    }, 20_000);
  });
  onDestroy(() => {
    clearInterval(timer);
    stopWatching?.();
  });
</script>

<SeoHead title="Your practice account — Arabic Diraco" description="Your practice portfolio: practice money, simulated orders and holdings." />

<div class="au-page">
  <a class="back" href="/invest">← Practice market</a>

  <header class="head">
    <div>
      <p class="sym">{portfolio?.account.number ? `Practice account ${portfolio.account.number}` : 'Practice account'}</p>
      <h1>Your practice portfolio</h1>
    </div>
    <span class="tag">Simulated</span>
  </header>

  {#if onDevice && !portfolio}
    <p class="notice" role="status">Opening your practice account…</p>
    <noscript><p class="notice">This page needs JavaScript: your practice account is kept in your browser.</p></noscript>
  {:else if !portfolio}
    <div class="gate-wrap">
      <PracticeGate access={data.access} returnTo="/invest/account" />
    </div>
  {:else}
    <p class="notice">{portfolio.notice}{#if onDevice}{' '}Your account is kept in this browser only.{/if}</p>
    {#if notKept}
      <p class="ad-alert ad-alert--error" role="alert">Your browser doesn't let this website keep anything, so this account is gone when you leave the website.</p>
    {/if}

    {#if closed}
      <p class="status" role="status">This practice account is closed. You can still see its history.</p>
    {:else if restricted}
      <p class="status" role="status">This practice account may only sell for now{portfolio.account.statusReason ? `: ${portfolio.account.statusReason}` : '.'}</p>
    {/if}

    <section class="overview" aria-label="Account value">
      <div class="total">
        <span class="label">Total value</span>
        <span class="big">{money(portfolio.totalValue)}</span>
      </div>
      <dl class="figures">
        <div><dt>Invested</dt><dd>{money(portfolio.investedValue)}</dd></div>
        <div><dt>Buying power</dt><dd>{money(portfolio.buyingPower)}</dd></div>
        {#if base}
          <div><dt>Cash</dt><dd>{money(base.balance)}</dd></div>
          {#if base.reserved.amount > 0}<div><dt>Held for open orders</dt><dd>{money(base.reserved)}</dd></div>{/if}
        {/if}
      </dl>
    </section>

    {#if 'listsMissing' in data && data.listsMissing}
      <p class="ad-alert ad-alert--error" role="alert">Orders and activity could not be loaded right now. Your balances above are up to date.</p>
    {/if}

    <section class="au-section" aria-labelledby="pos-h">
      <div class="sec-head">
        <h2 class="au-section-title" id="pos-h">Holdings</h2>
        <a class="link" href="/invest">Find something to buy</a>
      </div>
      {#if !portfolio.positions.length}
        <div class="mk-empty">
          <strong>No holdings yet</strong>
          Pick a stock or ETF in the <a href="/invest">practice market</a> and place a practice order.
        </div>
      {:else}
        <div class="wrap">
          <table class="mk-table">
            <caption class="sr-only">Your practice holdings at simulated prices</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Shares</th>
                <th scope="col" class="mk-hide-sm">Average cost</th>
                <th scope="col" class="mk-hide-sm">Price</th>
                <th scope="col">Value</th>
                <th scope="col">Gain</th>
              </tr>
            </thead>
            <tbody>
              {#each portfolio.positions as p (p.instrumentId)}
                <tr>
                  <td>
                    <a class="mk-asset" href="/invest/{p.symbol}">
                      <AssetMark kind="stock" symbol={p.symbol} size={36} />
                      <span class="mk-asset-text"><strong>{p.symbol}</strong><span>{p.name}</span></span>
                    </a>
                  </td>
                  <td>
                    {shares(p.quantity)}
                    {#if p.reserved > 0}<span class="sub">{shares(p.reserved)} in sell orders</span>{/if}
                  </td>
                  <td class="mk-hide-sm">{formatPrice(p.averageCost)}</td>
                  <td class="mk-hide-sm">
                    {formatPrice(p.price)}
                    {#if p.dayChangePercent != null}<span class="sub mk-{trend(p.dayChangePercent)}">{formatPercent(p.dayChangePercent)} today</span>{/if}
                  </td>
                  <td class="mk-num-strong">{money(p.marketValue)}</td>
                  <td class="mk-{trend(p.unrealisedGain?.amount)}">
                    {money(p.unrealisedGain)}
                    {#if p.unrealisedGainPercent != null}<span class="sub tone">{formatPercent(p.unrealisedGainPercent)}</span>{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="au-section" aria-labelledby="orders-h">
      <h2 class="au-section-title" id="orders-h">Open orders</h2>
      {#if cancelForm?.done}<p class="ad-alert ad-alert--success" role="status">Your {cancelForm.symbol} order is cancelled.</p>{/if}
      {#if cancelForm && !cancelForm.done}<p class="ad-alert ad-alert--error" role="alert">{cancelForm.message}</p>{/if}
      {#if !openOrders.length}
        <p class="muted">No open orders. Limit and stop orders wait here until their price is reached.</p>
      {:else}
        <ul class="orders">
          {#each openOrders as o (o.id)}
            <li>
              <div class="o-main">
                <a href="/invest/{o.symbol}"><strong>{o.symbol}</strong></a>
                <span>{orderKind(o, formatPrice)} · {shareCount(o.quantity)}{o.timeInForce === 'gtc' ? ' · until cancelled' : ' · today only'}</span>
                <span class="sub">{orderStatus(o.status)}{o.filledQuantity > 0 ? `, ${shares(o.filledQuantity)} filled` : ''} · placed {when(o.createdAtUtc)}</span>
              </div>
              {#if o.canCancel}
                <form
                  method="POST"
                  action="?/cancel"
                  use:enhance={({ cancel }) => {
                    if (onDevice) {
                      cancel();
                      cancelOnDevice(o);
                      return;
                    }
                    cancelling = o.id;
                    return async ({ update }) => {
                      await update({ reset: false });
                      cancelling = '';
                    };
                  }}
                >
                  <input type="hidden" name="id" value={o.id} />
                  <button class="ad-btn ad-btn--outline ad-btn--auto small" disabled={cancelling === o.id}>
                    {cancelling === o.id ? 'Cancelling…' : 'Cancel'}
                  </button>
                </form>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    {#if !closed}
      <section class="au-section" aria-labelledby="cash-h">
        <h2 class="au-section-title" id="cash-h">Practice money</h2>
        <p class="muted">Add practice money to try things out, or take it out again. It is never real money.</p>
        {#if cashForm?.done}<p class="ad-alert ad-alert--success" role="status">{done(cashForm)}</p>{/if}
        {#if cashForm && !cashForm.done}<p class="ad-alert ad-alert--error" role="alert">{cashForm.message}</p>{/if}
        <form
          class="cash"
          method="POST"
          action="?/deposit"
          novalidate
          use:enhance={({ action, cancel }) => {
            const way = action.search.includes('withdraw') ? 'withdraw' : 'deposit';
            if (onDevice) {
              cancel();
              moveOnDevice(way);
              return;
            }
            busy = way;
            return async ({ result, update }) => {
              await update({ reset: false });
              if (result.type === 'success') amount = '';
              busy = '';
            };
          }}
        >
          <input type="hidden" name="key" value={data.cashKey} />
          <div class="presets" role="group" aria-label="Quick amounts">
            {#each PRESETS as p}
              <button type="button" class="ad-chip" class:active={amount === String(p)} on:click={() => (amount = String(p))}>
                {p.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
              </button>
            {/each}
          </div>
          <div class="ad-field">
            <label for="amount">Amount in US dollars</label>
            <input
              id="amount"
              class="ad-input"
              class:is-invalid={!!cashForm?.fields?.amount}
              name="amount"
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              bind:value={amount}
              aria-invalid={!!cashForm?.fields?.amount}
              aria-describedby={cashForm?.fields?.amount ? 'amount-err' : undefined}
            />
            {#if cashForm?.fields?.amount}<p class="ad-error" id="amount-err">{cashForm.fields.amount}</p>{/if}
          </div>
          <div class="cash-actions">
            <button class="ad-btn ad-btn--auto" disabled={!!busy || restricted}>{busy === 'deposit' ? 'Adding…' : 'Add practice money'}</button>
            <button class="ad-btn ad-btn--outline ad-btn--auto" formaction="?/withdraw" disabled={!!busy}>
              {busy === 'withdraw' ? 'Taking out…' : 'Take out'}
            </button>
          </div>
          {#if base}<p class="mk-note">Available to take out: {money(base.available)}</p>{/if}
        </form>
      </section>
    {/if}

    {#if recentOrders.length}
      <section class="au-section" aria-labelledby="recent-h">
        <h2 class="au-section-title" id="recent-h">Recent orders</h2>
        <ul class="orders">
          {#each recentOrders as o (o.id)}
            <li>
              <div class="o-main">
                <a href="/invest/{o.symbol}"><strong>{o.symbol}</strong></a>
                <span>{orderKind(o, formatPrice)} · {shareCount(o.quantity)}</span>
                <span class="sub">
                  {orderStatus(o.status)}{o.filledQuantity > 0 ? `: ${shares(o.filledQuantity)} at ${formatPrice(o.averageFillPrice)}` : ''}{o.rejectReason
                    ? ` · ${o.rejectReason}`
                    : ''} · {when(o.closedAtUtc ?? o.createdAtUtc)}
                </span>
              </div>
              {#if o.filledQuantity > 0}<span class="o-value">{money(o.filledValue)}</span>{/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <section class="au-section" aria-labelledby="act-h">
      <h2 class="au-section-title" id="act-h">Activity</h2>
      {#if !activity.length}
        <p class="muted">Nothing has happened in this account yet.</p>
      {:else}
        <ul class="orders">
          {#each activity as a (a.entryNumber)}
            <li>
              <div class="o-main">
                <strong>{a.description}</strong>
                <span class="sub">{when(a.atUtc)}{a.moves.length ? ` · ${a.moves.join(', ')}` : ''}</span>
              </div>
              {#each a.cash as c}
                {#if c}<span class="o-value mk-{c.amount < 0 ? 'down' : 'up'}">{c.amount > 0 ? '+' : ''}{money(c)}</span>{/if}
              {/each}
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    {#if onDevice && $deviceAccount}
      <section class="au-section" aria-labelledby="again-h">
        <h2 class="au-section-title" id="again-h">Start again</h2>
        {#if startAgain}
          <p class="muted">This removes your practice money, holdings, orders and activity from this browser. You then start with $10,000 again.</p>
          <div class="cash-actions again">
            <button type="button" class="ad-btn ad-btn--auto" on:click={forget}>Yes, start again</button>
            <button type="button" class="ad-btn ad-btn--outline ad-btn--auto" on:click={() => (startAgain = false)}>Keep my account</button>
          </div>
        {:else}
          <p class="muted">Want a clean slate? You can empty this account and begin with $10,000 of practice money.</p>
          <div class="cash-actions again">
            <button type="button" class="ad-btn ad-btn--outline ad-btn--auto" on:click={() => (startAgain = true)}>Start again</button>
          </div>
        {/if}
      </section>
    {/if}
  {/if}

  <p class="mk-note disclaimer">
    Arabic Diraco does not offer real trading, brokerage or investment services. Practice accounts hold simulated money only; prices are simulated and are
    not investment advice.
  </p>
</div>

<style>
  .ad-field p {
    margin: 0;
  }

  .back {
    display: inline-block;
    margin-bottom: 1rem;
    color: var(--ad-muted);
    font-size: 0.9rem;
    font-weight: 600;
    text-decoration: none;
  }

  .back:hover {
    color: var(--ad-navy);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .sym {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 700;
    color: var(--ad-muted);
  }

  h1 {
    margin: 0.1rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.6rem, 3.5vw, 2.25rem);
    color: var(--ad-navy);
    line-height: 1.1;
  }

  .tag {
    flex: none;
    padding: 0.3rem 0.75rem;
    border-radius: 999px;
    background: var(--ad-band);
    color: var(--ad-ink);
    font-size: 0.8125rem;
    font-weight: 700;
  }

  .gate-wrap {
    margin-top: 2rem;
  }

  .notice {
    margin: 0.75rem 0 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .status {
    margin: 1rem 0 0;
    padding: 0.75rem 1rem;
    border-radius: 0.75rem;
    background: var(--ad-band);
    font-size: 0.9rem;
  }

  .overview {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1.25rem 2rem;
    margin-top: 1.75rem;
  }

  .total {
    display: grid;
  }

  .label {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  .big {
    font-family: 'Archivo', var(--ad-heading-font);
    font-size: clamp(2.25rem, 5vw, 3rem);
    font-weight: 800;
    color: var(--ad-navy);
    font-variant-numeric: tabular-nums;
  }

  .figures {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 2rem;
    margin: 0;
  }

  .figures div {
    display: grid;
  }

  dt {
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  dd {
    margin: 0;
    font-weight: 700;
    color: var(--ad-text);
    font-variant-numeric: tabular-nums;
  }

  .sec-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
  }

  .link,
  .o-main a {
    color: var(--ad-palm);
    font-weight: 600;
    font-size: 0.9rem;
    text-decoration: none;
  }

  .o-main a strong {
    color: var(--ad-navy);
  }

  .wrap {
    margin-top: 1rem;
    overflow-x: auto;
  }

  .sub {
    display: block;
    font-size: 0.8125rem;
    color: var(--ad-muted);
    font-weight: 500;
  }

  /* a coloured note keeps its up/down colour */
  .sub.mk-up {
    color: var(--mk-up);
  }

  .sub.mk-down {
    color: var(--mk-down);
  }

  .sub.tone {
    color: inherit;
  }

  .muted {
    margin: 0.75rem 0 0;
    color: var(--ad-muted);
    font-size: 0.9375rem;
  }

  .orders {
    margin: 1rem 0 0;
    padding: 0;
    list-style: none;
  }

  .orders li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.85rem 0;
    border-top: 1px dashed var(--ad-line);
  }

  .o-main {
    display: grid;
    gap: 0.15rem;
    min-width: 0;
  }

  .o-main > span:not(.sub) {
    font-size: 0.9375rem;
    color: var(--ad-text);
  }

  .o-value {
    flex: none;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .small {
    min-height: 2.25rem;
    padding: 0.4rem 0.9rem;
    font-size: 0.875rem;
  }

  .cash {
    display: grid;
    gap: 1rem;
    max-width: 28rem;
    margin-top: 1rem;
  }

  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .cash-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  .again {
    margin-top: 1rem;
  }

  .ad-alert {
    margin: 1rem 0 0;
  }

  .disclaimer {
    margin-top: 3rem;
  }

  @media (max-width: 520px) {
    .orders li {
      align-items: flex-start;
    }
  }
</style>
