<script lang="ts">
  import { tick } from 'svelte';
  import { enhance } from '$app/forms';
  import { formatPrice } from '$lib/markets/format';
  import type { TicketInput } from '$lib/invest/ticket';
  import type { DiracoAppOrder, DiracoBankAccount } from '$lib/server/diracoBank';
  import type { BrokerageInstrument } from '@arabicdiraco/sdk';

  export let instrument: BrokerageInstrument;
  export let signedIn: boolean;
  export let diracoBank: DiracoBankAccount;
  export let diracoPayUrl: string;
  export let appOrders: DiracoAppOrder[] = [];
  export let orderKey: string;
  export let form: {
    action?: string;
    ticket?: TicketInput;
    appOrder?: DiracoAppOrder;
    diracoBank?: DiracoBankAccount;
    message?: string;
    fields?: Record<string, string>;
  } | null;

  const TYPES = [
    { key: 'market', label: 'Market', hint: 'Executes in the Diraco app at the current market price.' },
    { key: 'limit', label: 'Limit', hint: 'Only executes at your limit price or better.' },
    { key: 'stop', label: 'Stop-loss', hint: 'Triggers when the price hits your stop-loss price.' },
    { key: 'stop_limit', label: 'Stop limit', hint: 'Triggers a limit order once your stop-loss price is reached.' }
  ] as const;

  const start: TicketInput | undefined = form?.action === 'sendToApp' ? form.ticket : undefined;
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

  $: bank = form?.action === 'linkBank' && form.diracoBank ? form.diracoBank : diracoBank;
  $: fields = form?.action === 'sendToApp' && !form.appOrder ? form.fields ?? {} : {};
  $: refused = form?.action === 'sendToApp' && form.message && !form.appOrder ? form.message : '';
  $: sentOrder = form?.action === 'sendToApp' && form.appOrder ? form.appOrder : null;
  $: limitNeeded = type === 'limit' || type === 'stop_limit';
  $: stopRequired = type === 'stop' || type === 'stop_limit';
  $: amountMode = type === 'market' && by === 'amount';
  $: halted = instrument.status === 'halted';
  $: currentPrice = instrument.quote?.price ?? null;
  $: suggestedStop = currentPrice != null ? (currentPrice * 0.95).toFixed(2) : '';
  $: qtyNum = Number(quantity);
  $: amtNum = Number(notional);
  $: limNum = Number(limitPrice);
  $: estPrice = limitNeeded && limNum > 0 ? limNum : currentPrice;
  $: estTotal = amountMode
    ? amtNum > 0
      ? amtNum
      : null
    : qtyNum > 0 && estPrice != null
      ? qtyNum * estPrice
      : null;
  $: back = encodeURIComponent(`/invest/${instrument.symbol}`);

  const fieldId = (name: string) => `ticket-${name}`;
  const orderTypeLabel = (t: string) =>
    t === 'stop' ? 'Stop-loss' : t === 'stop_limit' ? 'Stop limit' : t === 'limit' ? 'Limit' : 'Market';
</script>

<section class="ticket" aria-labelledby="ticket-h">
  <h2 id="ticket-h">Order via Diraco app</h2>

  {#if !signedIn}
    <div class="gate">
      <h3>Sign in to invest</h3>
      <p>Sign in with AUTHENTIC to check your Diraco bank account and send orders with stop-loss to the Diraco app.</p>
      <a class="ad-btn ad-btn--auto" href="/login?redirectTo={back}" data-sveltekit-reload>Sign in</a>
    </div>
  {:else if !bank.hasAccount}
    <div class="gate">
      <h3>Open a Diraco bank account</h3>
      <p>
        Buying and selling goes through the Diraco app. You don't have a Diraco bank account connected yet — open one
        first to place orders with stop-loss and send them straight to your Diraco app.
      </p>
      {#if diracoPayUrl}
        <a class="ad-btn" href="{diracoPayUrl}/personal" target="_blank" rel="noopener noreferrer">
          Open a Diraco bank account
        </a>
      {:else}
        <p class="mk-note">Diraco Pay is not open yet, so you can't open an account at the moment. <a href="/Banking">What it will be</a></p>
      {/if}
      <form
        method="POST"
        action="?/linkBank"
        class="link-form"
        use:enhance={() => {
          busy = 'link';
          return async ({ update }) => {
            await update({ reset: false, invalidateAll: true });
            busy = '';
          };
        }}
      >
        <button type="submit" class="ad-btn ad-btn--outline" disabled={busy === 'link'}>
          {busy === 'link' ? 'Checking Diraco account…' : 'I already have a Diraco bank account'}
        </button>
      </form>
    </div>
  {:else}
    <div class="bank-pill" aria-label="Connected Diraco bank account">
      <span class="bank-dot" aria-hidden="true"></span>
      <span class="bank-meta">
        <strong>Diraco Bank connected</strong>
        <span>{bank.iban || bank.accountName}</span>
      </span>
    </div>

    {#if sentOrder}
      <div class="ad-alert ad-alert--success sent-box" role="status">
        <strong>Order sent to Diraco app</strong>
        <p>
          Ref <code>{sentOrder.reference}</code> · {sentOrder.side === 'buy' ? 'Buy' : 'Sell'}
          {sentOrder.quantity != null ? `${sentOrder.quantity} shares of` : formatPrice(sentOrder.notional)}
          {sentOrder.symbol} ({orderTypeLabel(sentOrder.orderType)}){sentOrder.stopLossPrice != null
            ? ` · Stop-loss ${formatPrice(sentOrder.stopLossPrice)}`
            : ''}.
        </p>
        <div class="sent-actions">
          <a class="ad-btn ad-btn--auto sent-btn" href={sentOrder.webHandoffUrl} target="_blank" rel="noopener noreferrer">
            Open in Diraco app
          </a>
        </div>
      </div>
    {/if}

    <form
      method="POST"
      action="?/sendToApp"
      novalidate
      use:enhance={() => {
        busy = 'send';
        return async ({ result, update }) => {
          await update({ reset: false, invalidateAll: true });
          if (result.type === 'success') {
            await tick();
            quantity = '';
            notional = '';
            stopPrice = '';
            clientOrderId = orderKey;
          }
          busy = '';
        };
      }}
    >
      <input type="hidden" name="clientOrderId" value={clientOrderId} />
      <input type="hidden" name="instrumentName" value={instrument.name} />
      <input type="hidden" name="estimatedPrice" value={currentPrice ?? ''} />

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
          {#if fields.notional}<p class="ad-error">{fields.notional}</p>{/if}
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
          {#if fields.quantity}<p class="ad-error">{fields.quantity}</p>{/if}
        </div>
      {/if}

      {#if limitNeeded}
        <div class="ad-field">
          <label for={fieldId('limit')}>Limit price (USD)</label>
          <input
            id={fieldId('limit')}
            class="ad-input"
            class:is-invalid={!!fields.limitPrice}
            name="limitPrice"
            inputmode="decimal"
            autocomplete="off"
            placeholder={formatPrice(currentPrice)}
            bind:value={limitPrice}
            aria-invalid={!!fields.limitPrice}
          />
          {#if fields.limitPrice}<p class="ad-error">{fields.limitPrice}</p>{/if}
        </div>
      {/if}

      <div class="ad-field">
        <label for={fieldId('stop')}>
          Stop-loss price (USD){stopRequired ? '' : ' — optional'}
        </label>
        <input
          id={fieldId('stop')}
          class="ad-input"
          class:is-invalid={!!fields.stopPrice}
          name="stopPrice"
          inputmode="decimal"
          autocomplete="off"
          placeholder={suggestedStop ? `$${suggestedStop}` : '0.00'}
          bind:value={stopPrice}
          aria-invalid={!!fields.stopPrice}
        />
        {#if fields.stopPrice}
          <p class="ad-error">{fields.stopPrice}</p>
        {:else}
          <p class="ad-hint">Automatically exits if {instrument.symbol} drops to this price in the Diraco app.</p>
        {/if}
      </div>

      <div class="ad-field">
        <label for={fieldId('tif')}>Valid</label>
        <select id={fieldId('tif')} class="ad-input" name="timeInForce" bind:value={timeInForce}>
          <option value="day">Today only</option>
          <option value="gtc">Until cancelled</option>
        </select>
      </div>

      {#if estTotal != null || stopPrice.trim()}
        <div class="preview">
          <dl>
            {#if estTotal != null}
              <div><dt>Estimated value</dt><dd>{formatPrice(estTotal)}</dd></div>
            {/if}
            {#if stopPrice.trim() && Number(stopPrice) > 0}
              <div><dt>Stop-loss trigger</dt><dd>{formatPrice(Number(stopPrice))}</dd></div>
            {/if}
            <div><dt>Execution</dt><dd>Confirm in Diraco app</dd></div>
          </dl>
        </div>
      {/if}

      {#if refused}<p class="ad-alert ad-alert--error" role="alert">{refused}</p>{/if}

      <button type="submit" class="ad-btn" disabled={!!busy}>
        {busy === 'send' ? 'Sending to Diraco app…' : `Send ${side} order to Diraco app`}
      </button>

      {#if halted}<p class="mk-note">Trading in {instrument.symbol} is currently halted.</p>{/if}
      <p class="mk-note">Orders prepared here are sent to your Diraco app to review and confirm with Face ID.</p>
    </form>

    {#if appOrders.length > 0}
      <div class="orders-list">
        <h3>Sent to Diraco app ({appOrders.length})</h3>
        <ul>
          {#each appOrders as o (o.id)}
            <li>
              <div class="ord-top">
                <strong>{o.side === 'buy' ? 'Buy' : 'Sell'} {o.quantity != null ? `${o.quantity} ${o.symbol}` : `${formatPrice(o.notional)} ${o.symbol}`}</strong>
                <span class="ord-ref">{o.reference}</span>
              </div>
              <p class="ord-sub">
                {orderTypeLabel(o.orderType)}
                {#if o.limitPrice != null} · Limit {formatPrice(o.limitPrice)}{/if}
                {#if o.stopLossPrice != null} · Stop-loss {formatPrice(o.stopLossPrice)}{/if}
              </p>
              <div class="ord-actions">
                <a href={o.webHandoffUrl} target="_blank" rel="noopener noreferrer">Open in Diraco app →</a>
                <form
                  method="POST"
                  action="?/cancelAppOrder"
                  use:enhance={() => {
                    return async ({ update }) => {
                      await update({ invalidateAll: true });
                    };
                  }}
                >
                  <input type="hidden" name="orderId" value={o.id} />
                  <button type="submit" class="ord-cancel">Cancel</button>
                </form>
              </div>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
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
    background: #ffffff;
    box-shadow: var(--shadow-md);
  }

  h2 {
    margin: 0 0 1rem;
    font-size: 1.1rem;
    color: var(--ad-navy);
  }

  .gate {
    display: grid;
    gap: 0.75rem;
    padding: 1.25rem;
    border-radius: 14px;
    background: var(--ad-band);
  }

  .gate h3 {
    margin: 0;
    font-size: 1.05rem;
    color: var(--ad-navy);
  }

  .gate p {
    margin: 0;
    font-size: 0.9375rem;
    line-height: 1.55;
    color: var(--ad-text);
  }

  .link-form {
    margin: 0;
  }

  .bank-pill {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.65rem 0.875rem;
    margin-bottom: 1rem;
    border-radius: 12px;
    background: var(--ad-fill);
  }

  .bank-dot {
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 50%;
    background: var(--ad-success);
    flex-shrink: 0;
  }

  .bank-meta {
    display: grid;
    min-width: 0;
    font-size: 0.8125rem;
    line-height: 1.3;
  }

  .bank-meta strong {
    color: var(--ad-ink);
  }

  .bank-meta span {
    color: var(--ad-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sent-box {
    display: grid;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }

  .sent-box p {
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.5;
  }

  .sent-box code {
    font-weight: 700;
  }

  .sent-actions {
    margin-top: 0.25rem;
  }

  .sent-btn {
    min-height: 2.25rem;
    padding: 0.4rem 0.9rem;
    font-size: 0.875rem;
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

  .by label.on {
    background: #ffffff;
    box-shadow: 0 1px 3px rgba(16, 18, 24, 0.12);
  }

  .sides label.on {
    background: var(--ad-ink);
    color: #ffffff;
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

  .preview {
    padding: 0.9rem 1rem;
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
    font-size: 0.875rem;
  }

  dt {
    color: var(--ad-muted);
  }

  dd {
    margin: 0;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .mk-note {
    margin: 0;
  }

  .orders-list {
    margin-top: 1.25rem;
    padding-top: 1rem;
    border-top: 1px solid var(--ad-line);
  }

  .orders-list h3 {
    margin: 0 0 0.75rem;
    font-size: 0.9rem;
    color: var(--ad-navy);
  }

  .orders-list ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.65rem;
  }

  .orders-list li {
    padding: 0.75rem;
    border-radius: 12px;
    background: var(--ad-band);
    font-size: 0.85rem;
  }

  .ord-top {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    align-items: baseline;
  }

  .ord-ref {
    font-size: 0.75rem;
    font-family: var(--font-mono);
    color: var(--ad-muted);
  }

  .ord-sub {
    margin: 0.25rem 0 0.5rem;
    color: var(--ad-muted);
  }

  .ord-actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  .ord-actions a {
    color: var(--ad-palm);
    font-weight: 600;
    text-decoration: none;
  }

  .ord-actions a:hover {
    text-decoration: underline;
  }

  .ord-actions form {
    display: inline;
  }

  .ord-cancel {
    padding: 0;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--ad-error);
    cursor: pointer;
  }

  .ord-cancel:hover {
    text-decoration: underline;
  }

  @media (max-width: 640px) {
    .ticket {
      margin-inline: -1.25rem;
      padding-inline: 1.25rem;
      border-radius: 0;
      border-inline: 0;
    }
  }
</style>
