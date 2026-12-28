<script lang="ts">
  import { onMount } from 'svelte';
  import type { BrokerageInstrument, BrokerageOrder } from '@arabicdiraco/sdk';
  import { checkOrder, openAccount, placeOrder, viewAccount, type OrderInput } from '$lib/invest/deviceAccount';
  import { changeDevice, deviceAccount, watchDevice } from '$lib/invest/deviceStore';
  import { money, orderKind, shareCount, shares } from '$lib/invest/format';
  import { formatPrice } from '$lib/markets/format';

  /** Buys and sells with practice money, in an account that is kept in this browser. */
  export let instrument: BrokerageInstrument;

  const TYPES = [
    { key: 'market', label: 'Market', hint: 'Done right away at the price of this moment.' },
    { key: 'limit', label: 'Limit', hint: 'Waits until the price is as good as your limit, or better.' },
    { key: 'stop', label: 'Stop', hint: 'Waits until the price reaches your stop, then takes the price of that moment.' },
    { key: 'stop_limit', label: 'Stop limit', hint: 'Waits until the price reaches your stop, then becomes a limit order.' }
  ] as const;

  let side: OrderInput['side'] = 'buy';
  let type: OrderInput['type'] = 'market';
  let timeInForce: OrderInput['timeInForce'] = 'gtc';
  let by: 'shares' | 'amount' = 'shares';
  let amount = '';
  let limitPrice = '';
  let stopPrice = '';

  let ready = false;
  let tried = false;
  let placed: BrokerageOrder | null = null;
  let notKept = false;

  onMount(() => {
    ready = true;
    return watchDevice();
  });

  const number = (text: string) => {
    const n = Number(text.replace(/[,\s$]/g, ''));
    return text.trim() && Number.isFinite(n) ? n : undefined;
  };

  $: symbol = instrument.symbol;
  $: price = instrument.quote?.price ?? null;
  $: needsLimit = type === 'limit' || type === 'stop_limit';
  $: needsStop = type === 'stop' || type === 'stop_limit';
  $: inDollars = type === 'market' && by === 'amount';
  $: input = {
    symbol,
    side,
    type,
    timeInForce,
    ...(inDollars ? { notional: number(amount) ?? 0 } : { quantity: number(amount) }),
    ...(needsLimit ? { limitPrice: number(limitPrice) } : {}),
    ...(needsStop ? { stopPrice: number(stopPrice) } : {})
  } satisfies OrderInput;
  $: account = $deviceAccount ?? openAccount(0);
  $: check = ready && price ? checkOrder(account, input) : null;
  $: problems = tried ? check?.problems ?? {} : {};
  $: view = ready ? viewAccount(account).portfolio : null;
  $: mine = view?.positions.find((p) => p.symbol === symbol);

  function submit() {
    tried = true;
    placed = null;
    if (!ready || Object.keys(checkOrder(account, input).problems).length) return;
    notKept = !changeDevice((a) => {
      const done = placeOrder(a, input);
      placed = done?.order ?? null;
      return done?.account ?? a;
    });
    if (placed) {
      amount = '';
      tried = false;
    }
  }
</script>

<section class="ticket" aria-labelledby="practice-h">
  <h2 id="practice-h">Practise with {symbol}</h2>
  <p class="have">
    {#if view}
      {money(view.buyingPower)} of practice money{#if mine}, and {shareCount(mine.quantity)} of {symbol}{/if}.
      <a href="/invest/account">Your practice account</a>
    {:else}
      You practise with made-up money. <a href="/invest/account">Your practice account</a>
    {/if}
  </p>

  {#if placed}
    <div class="ad-alert ad-alert--success" role="status">
      {#if placed.status === 'filled'}
        <strong>{placed.side === 'buy' ? 'Bought' : 'Sold'}: {shareCount(placed.quantity)} of {symbol}</strong>
        <span>At {formatPrice(placed.averageFillPrice)} each, with {money(placed.fees)} costs.</span>
      {:else}
        <strong>Your order is waiting</strong>
        <span>{orderKind(placed, formatPrice)} · {shareCount(placed.quantity)}. You can cancel it in your practice account.</span>
      {/if}
    </div>
  {/if}
  {#if notKept}
    <p class="ad-alert ad-alert--error" role="alert">Your browser doesn't let this website keep anything, so this order is gone when you leave the page.</p>
  {/if}

  <form on:submit|preventDefault={submit} novalidate>
    <div class="pick" role="radiogroup" aria-label="Buy or sell">
      <label class:on={side === 'buy'}><input type="radio" name="side" value="buy" bind:group={side} />Buy</label>
      <label class:on={side === 'sell'}><input type="radio" name="side" value="sell" bind:group={side} />Sell</label>
    </div>

    <label class="ad-field">
      <span>Order type</span>
      <select class="ad-input" bind:value={type}>
        {#each TYPES as t}<option value={t.key}>{t.label}</option>{/each}
      </select>
      <small class="ad-hint">{TYPES.find((t) => t.key === type)?.hint}</small>
    </label>

    {#if type === 'market'}
      <div class="pick light" role="radiogroup" aria-label="Order in">
        <label class:on={by === 'shares'}><input type="radio" name="by" value="shares" bind:group={by} />Shares</label>
        <label class:on={by === 'amount'}><input type="radio" name="by" value="amount" bind:group={by} />Dollars</label>
      </div>
    {/if}

    <label class="ad-field">
      <span>{inDollars ? 'Amount in US dollars' : 'Number of shares'}</span>
      <input
        class="ad-input"
        class:is-invalid={!!(problems.quantity ?? problems.notional)}
        inputmode="decimal"
        autocomplete="off"
        placeholder={inDollars ? '500' : '1'}
        bind:value={amount}
        aria-invalid={!!(problems.quantity ?? problems.notional)}
      />
      {#if problems.quantity ?? problems.notional}<small class="ad-error" role="alert">{problems.quantity ?? problems.notional}</small>{/if}
    </label>

    {#if needsStop}
      <label class="ad-field">
        <span>Stop price in US dollars</span>
        <input class="ad-input" class:is-invalid={!!problems.stopPrice} inputmode="decimal" autocomplete="off" placeholder={price?.toFixed(2)} bind:value={stopPrice} aria-invalid={!!problems.stopPrice} />
        {#if problems.stopPrice}<small class="ad-error" role="alert">{problems.stopPrice}</small>{/if}
      </label>
    {/if}
    {#if needsLimit}
      <label class="ad-field">
        <span>Limit price in US dollars</span>
        <input class="ad-input" class:is-invalid={!!problems.limitPrice} inputmode="decimal" autocomplete="off" placeholder={price?.toFixed(2)} bind:value={limitPrice} aria-invalid={!!problems.limitPrice} />
        {#if problems.limitPrice}<small class="ad-error" role="alert">{problems.limitPrice}</small>{/if}
      </label>
    {/if}
    {#if type !== 'market'}
      <label class="ad-field">
        <span>Valid</span>
        <select class="ad-input" bind:value={timeInForce}>
          <option value="gtc">Until you cancel it</option>
          <option value="day">Today only</option>
        </select>
      </label>
    {/if}

    {#if check && check.quantity > 0}
      <dl class="sum">
        <div><dt>{shares(check.quantity)} × {formatPrice(check.price)}</dt><dd>{formatPrice(check.value / 100)}</dd></div>
        <div><dt>Costs</dt><dd>{formatPrice(check.fee / 100)}</dd></div>
        <div class="total"><dt>{side === 'buy' ? 'You pay about' : 'You get about'}</dt><dd>{formatPrice(check.total / 100)}</dd></div>
      </dl>
    {/if}
    {#if problems.order}<p class="ad-alert ad-alert--error" role="alert">{problems.order}</p>{/if}

    <button class="ad-btn" disabled={!ready || !price}>{side === 'buy' ? 'Buy' : 'Sell'} with practice money</button>
    <noscript><p class="ad-hint">Practising needs JavaScript: your practice account is kept in your browser.</p></noscript>
  </form>
</section>

<style>
  .ticket {
    padding: 1.25rem;
    border: 1px solid var(--ad-card-line);
    border-radius: 16px;
    background: #ffffff;
    box-shadow: var(--shadow-md);
  }

  h2 {
    margin: 0;
    font-size: 1.1rem;
  }

  .have {
    margin: 0.35rem 0 1rem;
    font-size: 0.875rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .have a {
    font-weight: 600;
    color: var(--ad-palm);
  }

  .ad-alert {
    display: grid;
    gap: 0.25rem;
    margin: 0 0 1rem;
  }

  form {
    display: grid;
    gap: 1rem;
  }

  small {
    line-height: 1.45;
  }

  .pick {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.25rem;
    padding: 0.25rem;
    border-radius: 999px;
    background: var(--ad-fill);
  }

  .pick label {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 2.5rem;
    border-radius: 999px;
    font-family: var(--ad-heading-font);
    font-size: 0.9rem;
    font-weight: 700;
    color: var(--ad-navy);
    cursor: pointer;
  }

  .pick label.on {
    background: var(--ad-ink);
    color: #ffffff;
  }

  .pick.light label.on {
    background: #ffffff;
    color: var(--ad-navy);
    box-shadow: 0 1px 3px rgba(16, 18, 24, 0.12);
  }

  .pick input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .pick label:focus-within {
    outline: 2px solid var(--ad-sky);
    outline-offset: 1px;
  }

  .sum {
    display: grid;
    gap: 0.4rem;
    margin: 0;
    padding: 0.9rem 1rem;
    border-radius: 12px;
    background: var(--ad-band);
    font-size: 0.875rem;
  }

  .sum div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }

  dt {
    color: var(--ad-muted);
  }

  dd {
    margin: 0;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .total dt {
    color: var(--ad-text);
  }

  @media (max-width: 640px) {
    .ticket {
      margin-inline: calc(var(--gutter) * -1);
      padding-inline: var(--gutter);
      border-radius: 0;
      border-inline: 0;
    }
  }
</style>
