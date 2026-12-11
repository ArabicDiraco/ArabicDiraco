<script lang="ts">
  import { tick } from 'svelte';
  import { enhance } from '$app/forms';
  import PracticeGate from '$components/invest/PracticeGate.svelte';
  import { formatPrice } from '$lib/markets/format';
  import { money, orderKind, orderStatus, shareCount, shares } from '$lib/invest/format';
  import { ticketSignature, type TicketInput } from '$lib/invest/ticket';
  import type { PracticeAccess } from '$lib/invest/access';
  import type { BrokerageInstrument, BrokerageMoney, BrokerageOrder, BrokerageOrderPreview, BrokeragePosition } from '@arabicdiraco/sdk';

  export let instrument: BrokerageInstrument;
  export let access: PracticeAccess;
  export let account: { status: string; buyingPower: BrokerageMoney; position: BrokeragePosition | null } | null;
  /** A fresh key from each page load; it travels with the order so a repeat gives the same order. */
  export let orderKey: string;
  export let form: {
    action?: string;
    ticket?: TicketInput;
    preview?: BrokerageOrderPreview;
    order?: BrokerageOrder;
    message?: string;
    fields?: Record<string, string>;
  } | null;

  const TYPES = [
    { key: 'market', label: 'Market', hint: 'Buys or sells now at the practice price.' },
    { key: 'limit', label: 'Limit', hint: 'Only at your price or better. Waits until the price is reached.' },
    { key: 'stop', label: 'Stop', hint: 'Becomes a market order once the price reaches your stop price.' },
    { key: 'stop_limit', label: 'Stop limit', hint: 'Becomes a limit order once the price reaches your stop price.' }
  ] as const;

  const start: TicketInput | undefined = form?.action === 'preview' || form?.action === 'place' ? form.ticket : undefined;
  let side = start?.side ?? 'buy';
  let type = start?.type ?? 'market';
  let timeInForce = start?.timeInForce ?? 'day';
  let by = start?.by ?? 'shares';
  let quantity = start?.quantity ?? '';
  let notional = start?.notional ?? '';
  let limitPrice = start?.limitPrice ?? '';
  let stopPrice = start?.stopPrice ?? '';
  let clientOrderId = orderKey;
  let busy = '';

  $: ticket = { side, type, timeInForce, by, quantity, notional, limitPrice, stopPrice } as TicketInput;
  $: signature = ticketSignature(ticket);
  $: fields = (form?.action === 'preview' || form?.action === 'place') && !form.order && !form.preview ? form.fields ?? {} : {};
  // a preview is shown only while the ticket still says what was checked
  $: preview = form?.action === 'preview' && form.preview && form.ticket && ticketSignature(form.ticket) === signature ? form.preview : null;
  $: refused = (form?.action === 'preview' || form?.action === 'place') && form.message && !form.order && !form.preview ? form.message : '';
  $: placed = form?.action === 'place' && form.order ? form.order : null;
  $: limitNeeded = type === 'limit' || type === 'stop_limit';
  $: stopNeeded = type === 'stop' || type === 'stop_limit';
  $: amountMode = type === 'market' && by === 'amount';
  $: position = account?.position ?? null;
  $: halted = instrument.status === 'halted';
  $: quantityHint = instrument.quantityDecimals ? `Up to ${instrument.quantityDecimals} decimals` : 'Whole shares only';

  const fieldId = (name: string) => `ticket-${name}`;
</script>

<section class="ticket" aria-labelledby="ticket-h">
  <h2 id="ticket-h">Practice order</h2>

  {#if access.state !== 'ready' || !account}
    <PracticeGate {access} returnTo="/invest/{instrument.symbol}" compact />
  {:else if account.status === 'closed'}
    <p class="muted">Your practice account is closed, so it can't place orders.</p>
  {:else}
    {#if placed}
      <div class="ad-alert {placed.status === 'rejected' ? 'ad-alert--error' : 'ad-alert--success'}" role="status">
        <strong>{placed.status === 'rejected' ? 'Order rejected' : 'Order placed'}</strong>
        {orderKind(placed, formatPrice)} · {shareCount(placed.quantity)} of {placed.symbol}: {orderStatus(placed.status)}{placed.filledQuantity > 0
          ? `, ${shares(placed.filledQuantity)} at ${formatPrice(placed.averageFillPrice)}`
          : ''}{placed.rejectReason ? `. ${placed.rejectReason}` : '.'}
        <a href="/invest/account">See your practice account</a>
      </div>
    {/if}

    <form
      method="POST"
      action="?/preview"
      novalidate
      use:enhance={({ action }) => {
        busy = action.search.includes('place') ? 'place' : 'preview';
        return async ({ result, update }) => {
          await update({ reset: false });
          if (result.type === 'success' && busy === 'place') {
            // the order is in: the next one gets the new key from the reloaded page
            await tick();
            quantity = '';
            notional = '';
            clientOrderId = orderKey;
          }
          busy = '';
        };
      }}
    >
      <input type="hidden" name="clientOrderId" value={clientOrderId} />

      <div class="sides" role="radiogroup" aria-label="Buy or sell">
        <label class:on={side === 'buy'}><input type="radio" name="side" value="buy" bind:group={side} />Buy</label>
        <label class:on={side === 'sell'}><input type="radio" name="side" value="sell" bind:group={side} />Sell</label>
      </div>

      <div class="ad-field">
        <label for={fieldId('type')}>Order type</label>
        <select id={fieldId('type')} class="ad-input" name="type" bind:value={type}>
          {#each TYPES as t}<option value={t.key}>{t.label}</option>{/each}
        </select>
        <p class="ad-hint">{TYPES.find((t) => t.key === type)?.hint}</p>
      </div>

      {#if type === 'market'}
        <div class="by" role="radiogroup" aria-label="Order in">
          <label class:on={by === 'shares'}><input type="radio" name="by" value="shares" bind:group={by} />Shares</label>
          <label class:on={by === 'amount'}><input type="radio" name="by" value="amount" bind:group={by} />Dollars</label>
        </div>
      {/if}

      {#if amountMode}
        <div class="ad-field">
          <label for={fieldId('notional')}>Amount in US dollars</label>
          <input
            id={fieldId('notional')}
            class="ad-input"
            class:is-invalid={!!fields.notional}
            name="notional"
            inputmode="decimal"
            autocomplete="off"
            placeholder="0.00"
            bind:value={notional}
            aria-invalid={!!fields.notional}
          />
          {#if fields.notional}<p class="ad-error">{fields.notional}</p>{:else}<p class="ad-hint">Rounded down to the shares it buys at the price when it fills.</p>{/if}
        </div>
      {:else}
        <div class="ad-field">
          <label for={fieldId('quantity')}>Shares</label>
          <input
            id={fieldId('quantity')}
            class="ad-input"
            class:is-invalid={!!fields.quantity}
            name="quantity"
            inputmode="decimal"
            autocomplete="off"
            placeholder="0"
            bind:value={quantity}
            aria-invalid={!!fields.quantity}
          />
          {#if fields.quantity}<p class="ad-error">{fields.quantity}</p>{:else}<p class="ad-hint">{quantityHint}</p>{/if}
        </div>
      {/if}

      {#if stopNeeded}
        <div class="ad-field">
          <label for={fieldId('stop')}>Stop price</label>
          <input
            id={fieldId('stop')}
            class="ad-input"
            class:is-invalid={!!fields.stopPrice}
            name="stopPrice"
            inputmode="decimal"
            autocomplete="off"
            placeholder={formatPrice(instrument.quote?.price)}
            bind:value={stopPrice}
            aria-invalid={!!fields.stopPrice}
          />
          {#if fields.stopPrice}<p class="ad-error">{fields.stopPrice}</p>{/if}
        </div>
      {/if}

      {#if limitNeeded}
        <div class="ad-field">
          <label for={fieldId('limit')}>Limit price</label>
          <input
            id={fieldId('limit')}
            class="ad-input"
            class:is-invalid={!!fields.limitPrice}
            name="limitPrice"
            inputmode="decimal"
            autocomplete="off"
            placeholder={formatPrice(instrument.quote?.price)}
            bind:value={limitPrice}
            aria-invalid={!!fields.limitPrice}
          />
          {#if fields.limitPrice}<p class="ad-error">{fields.limitPrice}</p>{/if}
        </div>
      {/if}

      <div class="ad-field">
        <label for={fieldId('tif')}>Valid</label>
        <select id={fieldId('tif')} class="ad-input" name="timeInForce" bind:value={timeInForce}>
          <option value="day">Today only</option>
          <option value="gtc">Until cancelled</option>
        </select>
      </div>

      <p class="have">
        {#if side === 'buy'}
          Buying power <strong>{money(account.buyingPower)}</strong>
        {:else if position}
          You hold <strong>{shareCount(position.quantity)}</strong>{position.reserved > 0 ? `, ${shares(position.reserved)} already in sell orders` : ''}
        {:else}
          You don't hold {instrument.symbol} yet.
        {/if}
      </p>

      {#if refused}<p class="ad-alert ad-alert--error" role="alert">{refused}</p>{/if}

      {#if preview}
        <div class="preview" aria-live="polite">
          <dl>
            <div><dt>Shares</dt><dd>{shares(preview.quantity)}</dd></div>
            <div><dt>{preview.type === 'market' ? 'Practice price now' : 'Your price'}</dt><dd>{formatPrice(preview.price)}</dd></div>
            <div><dt>Estimated value</dt><dd>{money(preview.estimatedValue)}</dd></div>
            <div><dt>Fee</dt><dd>{money(preview.estimatedFee)}</dd></div>
            <div class="sum"><dt>{preview.side === 'buy' ? 'Estimated total' : 'Estimated proceeds'}</dt><dd>{money(preview.estimatedTotal)}</dd></div>
          </dl>
          {#if preview.problems.length}
            <ul class="problems" role="alert">
              {#each preview.problems as p}<li>{p}</li>{/each}
            </ul>
          {:else}
            <p class="mk-note">A market order fills at the practice price when it runs, which may differ a little from this estimate.</p>
          {/if}
        </div>
      {/if}

      {#if preview && !preview.problems.length}
        <button class="ad-btn" formaction="?/place" disabled={!!busy}>
          {busy === 'place' ? 'Placing…' : `Place practice ${side === 'buy' ? 'buy' : 'sell'} order`}
        </button>
        <button class="ad-btn ad-btn--outline" disabled={!!busy}>{busy === 'preview' ? 'Checking…' : 'Check again'}</button>
      {:else}
        <button class="ad-btn" disabled={!!busy}>{busy === 'preview' ? 'Checking…' : 'Review order'}</button>
      {/if}

      {#if halted}<p class="mk-note">Trading in {instrument.symbol} is halted; new orders wait until it trades again.</p>{/if}
      <p class="mk-note">Practice money only. Nothing is sent to a real broker or exchange.</p>
    </form>
  {/if}
</section>

<style>
  .ad-field p {
    margin: 0;
  }

  .ticket {
    padding: 1.25rem;
    border: 1px solid var(--ad-card-line);
    border-radius: 16px;
    background: #fff;
    box-shadow: var(--shadow-md);
  }

  h2 {
    margin: 0 0 1rem;
    font-size: 1.1rem;
    color: var(--ad-navy);
  }

  form {
    display: grid;
    gap: 1rem;
  }

  .sides,
  .by {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.25rem;
    padding: 0.25rem;
    border-radius: 999px;
    background: var(--ad-fill);
  }

  .sides label,
  .by label {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 2.25rem;
    border-radius: 999px;
    font-family: var(--ad-heading-font);
    font-size: 0.9rem;
    font-weight: 700;
    color: var(--ad-navy);
    cursor: pointer;
  }

  .sides label.on,
  .by label.on {
    background: #fff;
    box-shadow: 0 1px 3px rgba(16, 18, 24, 0.12);
  }

  .sides label.on {
    background: var(--ad-ink);
    color: #fff;
    box-shadow: none;
  }

  .sides input,
  .by input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .sides label:focus-within,
  .by label:focus-within {
    outline: 2px solid var(--ad-sky);
    outline-offset: 1px;
  }

  select.ad-input {
    appearance: none;
    padding-right: 2.25rem;
    background-image: linear-gradient(45deg, transparent 50%, var(--ad-muted) 50%), linear-gradient(135deg, var(--ad-muted) 50%, transparent 50%);
    background-position:
      calc(100% - 1.1rem) 50%,
      calc(100% - 0.8rem) 50%;
    background-size: 0.3rem 0.3rem;
    background-repeat: no-repeat;
    cursor: pointer;
  }

  .have {
    margin: 0;
    font-size: 0.9rem;
    color: var(--ad-muted);
  }

  .have strong {
    color: var(--ad-text);
    font-variant-numeric: tabular-nums;
  }

  .preview {
    padding: 1rem;
    border-radius: 12px;
    background: var(--ad-band);
  }

  .preview dl {
    display: grid;
    gap: 0.4rem;
    margin: 0;
  }

  .preview dl div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    font-size: 0.9rem;
  }

  dt {
    color: var(--ad-muted);
  }

  dd {
    margin: 0;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .sum {
    padding-top: 0.4rem;
    border-top: 1px dashed var(--ad-line);
  }

  .problems {
    margin: 0.75rem 0 0;
    padding-left: 1.1rem;
    color: #8e1c1c;
    font-size: 0.875rem;
  }

  .ad-alert {
    margin: 0 0 1rem;
  }

  form .ad-alert {
    margin: 0;
  }

  .ad-alert a {
    display: block;
    margin-top: 0.25rem;
    color: inherit;
    font-weight: 600;
  }

  .muted {
    margin: 0;
    color: var(--ad-muted);
  }

  .mk-note {
    margin: 0;
  }

  /* phones: a big card runs edge to edge with square corners; its content stays on the 20px line */
  @media (max-width: 640px) {
    .ticket {
      margin-inline: -1.25rem;
      padding-inline: 1.25rem;
      border-radius: 0;
      border-inline: 0;
    }
  }
</style>
