<script lang="ts">
  import { enhance } from '$app/forms';
  import type { PageData } from './$types';
  import { amountText, isCrypto } from '$lib/bank';
  import { printedName } from '$lib/card';
  import CardFace from '$lib/components/bank/CardFace.svelte';
  import SandboxNote from '$lib/components/bank/SandboxNote.svelte';
  import BankGate from '$lib/components/bank/BankGate.svelte';

  /** The payer's Diraco Pay cards: order one, design it, freeze or unfreeze it, and (sandbox) try a payment. */
  export let data: PageData;
  export let form: { message?: string; done?: string; declined?: string; card?: string } | null;

  $: overview = data.overview;
  $: active = overview?.customer.status === 'active';
  $: money = (overview?.accounts ?? []).filter((a) => a.status === 'active' && !isCrypto(a.currency));
  $: cards = data.cards;
  let selected = data.shown ?? '';
  $: if (form?.card) selected = form.card;
  $: if (!cards.some((c) => c.id === selected)) selected = (cards.find((c) => c.status === 'active') ?? cards[0])?.id ?? '';
  $: card = cards.find((c) => c.id === selected);
  $: account = card ? overview?.accounts.find((a) => a.id === card?.accountId) : undefined;
  let ordering = !!data.design;
  $: if (form?.done) ordering = false;
  $: holder = printedName((overview?.customer.type === 'business' ? data.user?.displayName : overview?.customer.legalName) ?? '');
  let busy = false;
  const go = () => { busy = true; return async ({ update }: { update: () => Promise<void> }) => { busy = false; await update(); }; };
</script>

<svelte:head>
  <title>Card — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head">
    <div>
      <h1>Card</h1>
      <p>Pay online and in shops from your money account.</p>
    </div>
    {#if active && cards.length && !ordering}<div class="bk-actions"><button type="button" class="btn btn--secondary" on:click={() => (ordering = true)}>Order another card</button></div>{/if}
  </header>

  {#if active && overview}
    {#if form?.done}<p class="alert alert--success" role="status">{form.done}</p>{/if}
    {#if form?.declined}<p class="alert alert--error" role="status">{form.declined}</p>{/if}
    {#if form?.message}<p class="alert alert--error" role="alert">{form.message}</p>{/if}

    {#if !cards.length || ordering}
      <section class="bk-grid2">
        <div class="bk-panel">
          <h2>{cards.length ? 'Order another card' : 'Get your Diraco Pay card'}</h2>
          {#if money.length}
            <form method="POST" action="?/order" use:enhance={go}>
              <input type="hidden" name="design" value={data.design ?? ''} />
              <div class="field">
                <label for="acc">Pay from</label>
                <select id="acc" name="accountId" class="input">
                  {#each money as a}<option value={a.id}>{a.name} · {a.currency}</option>{/each}
                </select>
              </div>
              <fieldset class="field forms">
                <legend>Card</legend>
                <label class="opt"><input type="radio" name="form" value="virtual" checked /><span><b>Virtual</b><em>Ready at once, for online and phone payments.</em></span></label>
                <label class="opt"><input type="radio" name="form" value="physical" /><span><b>Physical</b><em>Sent to you; activate it when it arrives. It keeps the design you order it with.</em></span></label>
              </fieldset>
              <div class="row">
                <button class="btn" disabled={busy}>{busy ? 'Ordering…' : 'Order card'}</button>
                {#if cards.length}<button type="button" class="btn btn--secondary" on:click={() => (ordering = false)}>Cancel</button>{/if}
              </div>
            </form>
          {:else}
            <p class="bk-empty">A card pays from a money account (AED, EUR, USD or GBP). <a href="/dashboard/accounts">Open one</a></p>
          {/if}
        </div>
        <div class="preview" class:first={data.design}>
          <CardFace card={null} {holder} design={data.design} />
          <div class="row">
            <a class="btn btn--secondary" href="/dashboard/card/design{data.design ? `?design=${data.design}` : ''}">{data.design ? 'Change the design' : 'Design your own card'}</a>
            {#if data.design}<a class="btn btn--secondary" href="/dashboard/card">Take the white card</a>{/if}
          </div>
        </div>
        <div class="note"><SandboxNote /></div>
      </section>
    {:else if card}
      {#if cards.length > 1}
        <div class="bk-seg picker" role="tablist" aria-label="Cards">
          {#each cards as c}<button type="button" role="tab" class:on={c.id === selected} aria-selected={c.id === selected} on:click={() => (selected = c.id)}>•••• {c.last4}</button>{/each}
        </div>
      {/if}
      <section class="bk-grid2">
        <div class="left">
          <CardFace {card} />
          <div class="row">
            {#each card.status === 'active' ? ['freeze'] : card.status === 'frozen' ? ['unfreeze'] : card.status === 'requested' ? ['activate'] : [] as action}
              <form method="POST" action="?/change" use:enhance={go}>
                <input type="hidden" name="id" value={card.id} /><input type="hidden" name="action" value={action} />
                <button class="btn" disabled={busy}>{action === 'freeze' ? 'Freeze card' : action === 'unfreeze' ? 'Unfreeze card' : 'Activate card'}</button>
              </form>
            {/each}
            {#if card.form === 'virtual'}<a class="btn btn--secondary" href="/dashboard/card/design?card={card.id}">{card.design ? 'Change the design' : 'Design your card'}</a>{/if}
            <form method="POST" action="?/change" use:enhance={go} on:submit={(e) => { if (!confirm('Cancel this card for good? You can order a new one.')) e.preventDefault(); }}>
              <input type="hidden" name="id" value={card.id} /><input type="hidden" name="action" value="cancel" />
              <button class="btn btn--secondary" disabled={busy}>Cancel card</button>
            </form>
          </div>
          <dl class="bk-kv bk-panel">
            <dt>Status</dt><dd><span class="bk-status {card.status}">{card.status === 'requested' ? 'not active yet' : card.status}</span></dd>
            <dt>Type</dt><dd>{card.form === 'virtual' ? 'Virtual' : 'Physical'} {card.brand}</dd>
            <dt>Pays from</dt><dd>{account ? `${account.name} · ${amountText(account.balance.available, account.currency)} ${account.currency}` : card.accountNumber}</dd>
            {#if card.dailyLimit}<dt>Daily limit</dt><dd>{card.dailyLimit} {card.currency}</dd>{/if}
            {#if card.monthlyLimit}<dt>Monthly limit</dt><dd>{card.monthlyLimit} {card.currency}</dd>{/if}
            <dt>Online payments</dt><dd>{card.onlinePayments ? 'On' : 'Off'}</dd>
            <dt>Contactless</dt><dd>{card.contactless ? 'On' : 'Off'}</dd>
          </dl>
        </div>
        <div class="bk-panel bk-panel--band side">
          <h2>Try a payment</h2>
          <p>In the sandbox no shop is connected. Make a test payment to see it reserved on your account, or declined when the card is frozen or the balance is too low.</p>
          <form method="POST" action="?/test" use:enhance={go}>
            <input type="hidden" name="id" value={card.id} />
            <div class="field">
              <label for="merchant">Shop</label>
              <input id="merchant" name="merchant" class="input" maxlength="80" placeholder="Test shop" />
            </div>
            <div class="field">
              <label for="tamount">Amount in {card.currency}</label>
              <input id="tamount" name="amount" class="input" inputmode="decimal" required placeholder="25.00" />
            </div>
            <button class="btn btn--block" disabled={busy}>{busy ? 'Paying…' : 'Pay with card'}</button>
          </form>
          <SandboxNote />
        </div>
      </section>
    {/if}
  {:else}
    <BankGate />
  {/if}
</div>

<style>
  .row { display: flex; gap: 0.75rem; flex-wrap: wrap; }
  .left { display: grid; gap: 1.25rem; max-width: 26rem; width: 100%; }
  .picker { justify-self: start; max-width: 100%; }
  .preview { display: grid; gap: 1.25rem; max-width: 26rem; }
  .note { grid-column: 1 / -1; }
  .forms { border: 0; padding: 0; margin: 0 0 1.25rem; display: grid; gap: 0.625rem; }
  .forms legend { padding: 0; margin-bottom: 0.5rem; font-size: 0.875rem; font-weight: 600; }
  .opt { display: flex; gap: 0.75rem; align-items: start; padding: 0.875rem 1rem; border-radius: 12px; background: var(--ad-fill); cursor: pointer; }
  .opt input { margin-top: 0.25rem; accent-color: var(--ad-ink); }
  .opt span { display: grid; }
  .opt em { font-style: normal; font-size: 0.8125rem; color: var(--ad-muted); }
  .opt:has(input:checked) { background: #ffffff; outline: 2px solid var(--ad-ink); outline-offset: -2px; }
  /* In one column, the card someone just designed comes before the form. */
  @media (max-width: 960px) { .preview.first { order: -1; } }
  .side { display: grid; gap: 0.875rem; align-content: start; }
  .side h2, .side p { margin: 0; }
  .side > p { color: var(--ad-muted); font-size: 0.9375rem; }
  .side form { display: grid; }
</style>
