<script lang="ts">
  import { page } from '$app/stores';
  import { enhance } from '$app/forms';
  import { goto } from '$app/navigation';
  import type { ActionData, PageData } from './$types';
  import { amountText, dateTime, isCrypto } from '$lib/bank';
  import BankGate from '$lib/components/bank/BankGate.svelte';
  import SandboxNote from '$lib/components/bank/SandboxNote.svelte';

  /**
   * Get paid: make a payment link (one customer, one payment) or a QR code (for the counter: any customer, any number of
   * payments), copy or share it, show its QR code, and see what each link has brought in.
   */
  export let data: PageData;
  export let form: ActionData;

  $: overview = $page.data.overview;
  $: business = $page.data.membership?.type === 'business';
  $: active = overview?.customer.status === 'active';
  $: canSell = ($page.data.membership?.role ?? 'viewer') !== 'viewer';
  $: accounts = (overview?.accounts ?? []).filter((a: { currency: string }) => !isCrypto(a.currency));

  let kind: 'link' | 'qr' = $page.url.searchParams.get('new') === 'qr' ? 'qr' : 'link';
  let v: Record<string, string>;
  $: v = (form as { values?: Record<string, string> } | null)?.values ?? {};
  $: fields = ((form as { fields?: Record<string, string> } | null)?.fields ?? {}) as Record<string, string>;
  let busy = false;
  let copied = '';
  let filter: 'active' | 'all' = 'active';
  $: shownLinks = data.links.filter((l) => filter === 'all' || l.status === 'active');

  const linkUrl = (code: string) => `${data.diro}/l/${code}`;
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(linkUrl(code));
      copied = code;
      setTimeout(() => (copied = ''), 1800);
    } catch {
      /* clipboard blocked: the link is visible to select by hand */
    }
  }
  function share(l: { code: string; title: string }) {
    const text = `${l.title}: ${linkUrl(l.code)}`;
    if (navigator.share) navigator.share({ title: l.title, url: linkUrl(l.code) }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }
  // after creating, open the new link with its QR code
  $: if (form && 'created' in form && form.created && $page.url.searchParams.get('show') !== form.created) goto(`?show=${form.created}`, { replaceState: true, noScroll: true });
</script>

<svelte:head>
  <title>Get paid — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head rise">
    <div>
      <h1>Get paid</h1>
      <p>Payment links and QR codes. Customers pay by card or crypto; you receive it in your account.</p>
    </div>
  </header>

  {#if !active || !business}
    {#if active && !business}
      <section class="bk-panel bk-panel--band gate">
        <h2>Getting paid is for business accounts</h2>
        <p>Open a business account to make payment links and QR codes. Your personal account stays as it is.</p>
        <a class="btn" href="/dashboard/business">Open a business account</a>
      </section>
    {:else}
      <BankGate />
    {/if}
  {:else}
    {#if data.shown}
      {@const l = data.shown}
      <section class="shown rise" aria-labelledby="shown-title">
        <div class="qr" aria-hidden="true">{@html data.qrSvg}</div>
        <div class="shown-info">
          <p class="eyebrow">{l.reusable ? 'QR code · any number of payments' : 'Payment link · one payment'}</p>
          <h2 id="shown-title">{l.title}</h2>
          <p class="shown-amt">{l.amount ? `${amountText(l.amount, l.currency)} ${l.currency}` : 'Customer enters the amount'}</p>
          <div class="bk-address"><code>{linkUrl(l.code)}</code><button type="button" class="bk-copy" on:click={() => copy(l.code)}>{copied === l.code ? 'Copied' : 'Copy'}</button></div>
          <div class="shown-acts">
            <button type="button" class="btn btn--sm" on:click={() => share(l)}>Share</button>
            <button type="button" class="btn btn--secondary btn--sm" on:click={() => window.print()}>Print QR</button>
            <a class="btn btn--secondary btn--sm" href={linkUrl(l.code)} target="_blank" rel="noopener">Open pay page</a>
            <a class="btn btn--secondary btn--sm" href="/dashboard/sales?link={l.id}">Sales ({l.paymentCount})</a>
            <a class="close" href="/dashboard/get-paid" aria-label="Close">✕</a>
          </div>
          <p class="pay-with">Pays with {[l.acceptCard && 'card', l.acceptCrypto && 'crypto (USDC, BTC, ETH)'].filter(Boolean).join(' or ')} · into {l.accountNumber}</p>
        </div>
      </section>
    {/if}

    {#if form && 'message' in form && form.message}<p class="alert alert--error" role="alert">{form.message}</p>{/if}
    {#if form && 'cancelled' in form && form.cancelled}<p class="alert alert--success" role="status">“{form.cancelled}” is switched off. Customers can no longer pay with it.</p>{/if}

    <div class="layout">
      {#if canSell}
        <section class="bk-panel rise" style="--d: 60ms" aria-labelledby="new-title">
          <h2 id="new-title">New</h2>
          <div class="bk-seg" role="tablist" aria-label="What to make">
            <button type="button" role="tab" aria-selected={kind === 'link'} class:on={kind === 'link'} on:click={() => (kind = 'link')}>Payment link</button>
            <button type="button" role="tab" aria-selected={kind === 'qr'} class:on={kind === 'qr'} on:click={() => (kind = 'qr')}>QR code</button>
          </div>
          <p class="kind-hint">{kind === 'link' ? 'For one customer and one payment: an invoice, a deposit, an order. It closes once paid.' : 'For your counter, a stand or a menu. Any customer can pay, as often as needed.'}</p>
          <form method="POST" action="?/create" use:enhance={() => { busy = true; return async ({ update }) => { busy = false; await update({ reset: false }); }; }}>
            <input type="hidden" name="kind" value={kind} />
            <div class="field">
              <label for="title">{kind === 'link' ? 'What is it for?' : 'Name'}</label>
              <input id="title" name="title" class="input" class:is-invalid={fields.title} required maxlength="120" value={v.title ?? ''} placeholder={kind === 'link' ? 'Order 1043 · Website design' : 'Front desk'} />
              {#if fields.title}<span class="error">{fields.title}</span>{/if}
            </div>
            <div class="bk-row2">
              <div class="field">
                <label for="amount">Amount <span class="opt">{kind === 'qr' ? '(optional)' : ''}</span></label>
                <input id="amount" name="amount" class="input" class:is-invalid={fields.amount} inputmode="decimal" required={kind === 'link'} value={v.amount ?? ''} placeholder="0.00" />
                {#if fields.amount}<span class="error">{fields.amount}</span>{:else if kind === 'qr'}<span class="hint">Empty: the customer types the amount.</span>{/if}
              </div>
              <div class="field">
                <label for="accountId">Into account</label>
                <select id="accountId" name="accountId" class="input" value={v.accountId ?? accounts[0]?.id}>
                  {#each accounts as a}<option value={a.id}>{a.currency} · …{a.number.slice(-4)}</option>{/each}
                </select>
              </div>
            </div>
            <div class="field">
              <label for="description">Note for the customer <span class="opt">(optional)</span></label>
              <input id="description" name="description" class="input" maxlength="500" value={v.description ?? ''} />
            </div>
            <div class="field">
              <span class="label" id="pw-label">Customers can pay with</span>
              <div class="chips" role="group" aria-labelledby="pw-label">
                <label class="chip"><input type="checkbox" name="acceptCard" checked={v.acceptCard !== undefined || !form} /><span>Card</span></label>
                <label class="chip"><input type="checkbox" name="acceptCrypto" checked={v.acceptCrypto !== undefined || !form} /><span>Crypto</span></label>
              </div>
              <span class="hint">Fee: 1.5% for card, 1% for crypto. Crypto is converted to your account’s currency.</span>
            </div>
            {#if kind === 'link'}
              <div class="field">
                <label for="expiresInDays">Valid for</label>
                <select id="expiresInDays" name="expiresInDays" class="input" value={v.expiresInDays ?? '30'}>
                  <option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option><option value="0">No end date</option>
                </select>
              </div>
            {/if}
            <button class="btn btn--block" disabled={busy || !accounts.length}>{busy ? 'Making…' : kind === 'link' ? 'Make payment link' : 'Make QR code'}</button>
          </form>
        </section>
      {/if}

      <section class="bk-panel rise" style="--d: 100ms" aria-labelledby="links-title">
        <div class="sec-head">
          <h2 id="links-title">Your links and QR codes</h2>
          <div class="bk-seg small" role="group" aria-label="Show">
            <button type="button" class:on={filter === 'active'} aria-pressed={filter === 'active'} on:click={() => (filter = 'active')}>Active</button>
            <button type="button" class:on={filter === 'all'} aria-pressed={filter === 'all'} on:click={() => (filter = 'all')}>All</button>
          </div>
        </div>
        {#if shownLinks.length}
          <ul class="bk-list">
            {#each shownLinks as l}
              <li class="bk-row link" class:off={l.status !== 'active'}>
                <span class="bk-icon" aria-hidden="true">{l.reusable ? '▦' : '🔗'}</span>
                <a class="bk-what" href="?show={l.code}">
                  <b>{l.title}</b>
                  <em>{l.amount ? `${amountText(l.amount, l.currency)} ${l.currency}` : 'Open amount'} · {l.paymentCount} {l.paymentCount === 1 ? 'payment' : 'payments'}{l.expiresAtUtc && l.status === 'active' ? ` · until ${dateTime(l.expiresAtUtc)}` : ''}</em>
                </a>
                <span class="right">
                  {#if l.status !== 'active'}<span class="bk-status {l.status}">{l.status}</span>{/if}
                  {#if l.status === 'active'}
                    <button type="button" class="bk-copy" on:click={() => copy(l.code)}>{copied === l.code ? 'Copied' : 'Copy'}</button>
                    {#if canSell}
                      <form method="POST" action="?/cancel" use:enhance>
                        <input type="hidden" name="id" value={l.id} />
                        <button class="linkbtn" aria-label="Switch off {l.title}">Switch off</button>
                      </form>
                    {/if}
                  {/if}
                </span>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="bk-empty">{filter === 'active' ? 'No active links. Make one to get paid.' : 'Nothing made yet.'}</p>
        {/if}
      </section>
    </div>

    <SandboxNote>Test payments only: the pay page shows a sandbox notice and never asks for real card details.</SandboxNote>
  {/if}
</div>

<style>
  .gate { display: grid; gap: 0.75rem; justify-items: start; }
  .gate h2 { margin: 0; }
  .gate p { margin: 0; color: var(--ad-muted); }

  .layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 1.5rem; align-items: start; }
  .layout > * { min-width: 0; }
  .layout > :only-child { grid-column: 1 / -1; }
  .kind-hint { margin: 0.75rem 0 1rem; font-size: 0.875rem; color: var(--ad-muted); }
  .sec-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.5rem; }
  .sec-head h2 { margin: 0; }
  .small button { padding: 0.3125rem 0.75rem; font-size: 0.8125rem; }

  .link .bk-what { color: var(--ad-ink); text-decoration: none; }
  .link .bk-what:hover b { text-decoration: underline; }
  .link.off { opacity: 0.6; }
  .right { display: flex; align-items: center; gap: 0.5rem; }
  .right form { display: contents; }
  .linkbtn { border: 0; background: none; padding: 0.25rem; font: inherit; font-size: 0.8125rem; color: var(--ad-muted); cursor: pointer; text-decoration: underline; }

  .shown { display: grid; grid-template-columns: 13rem minmax(0, 1fr); gap: 1.75rem; align-items: center; padding: 1.5rem; border-radius: var(--radius-xl); background: #ffffff; border: 1px solid var(--ad-border); }
  .qr { padding: 0.75rem; border-radius: var(--radius-lg); background: #ffffff; border: 1px solid var(--ad-border); }
  .qr :global(svg) { display: block; width: 100%; height: auto; }
  .shown-info { display: grid; gap: 0.625rem; min-width: 0; }
  .eyebrow { margin: 0; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--ad-muted); }
  .shown h2 { margin: 0; font-size: 1.5rem; letter-spacing: -0.02em; }
  .shown-amt { margin: 0; font-family: var(--ad-heading-font); font-size: 1.25rem; font-weight: 600; }
  .shown-acts { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .close { margin-left: auto; display: grid; place-items: center; width: 2.25rem; height: 2.25rem; border-radius: 50%; background: var(--ad-fill); color: var(--ad-ink); text-decoration: none; }
  .pay-with { margin: 0; font-size: 0.8125rem; color: var(--ad-muted); }

  @media (max-width: 960px) {
    .layout { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 640px) {
    .shown { grid-template-columns: minmax(0, 1fr); justify-items: center; text-align: center; }
    .qr { width: 12rem; }
    .shown-acts { justify-content: center; }
    .close { margin-left: 0; }
    .right .bk-status { display: none; }
  }
  @media print {
    :global(body *) { visibility: hidden; }
    .shown, .shown * { visibility: visible; }
    .shown { position: fixed; inset: 0; grid-template-columns: 1fr; justify-items: center; border: 0; }
    .qr { width: 60mm; }
    .shown-acts, .bk-address, .pay-with { display: none; }
  }
</style>
