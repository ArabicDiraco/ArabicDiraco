<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import { comma, t } from '$lib/i18n';
  import { payFor, post } from '$lib/post';
  import { simChoices, type SimOffer } from '$lib/simChoice';
  import { dropTeam, keptTeam, MOST } from './team';

  /** Lines for many people in one order. Each row is one line: for somebody, or a spare one. */
  export let id: string;
  export let room: number;
  export let plans: { id: string; name: string; dataLabel: string; validityDays: number; priceCents: number; popular: boolean }[];
  export let people: { email: string; name: string; lines: number }[];
  export let offer: SimOffer;
  export let delivery: number | null;
  export let countries: string[];
  export let lastAddress: { name: string; phone: string; address: string; city: string; postcode: string; country: string };
  export let cardPayments: boolean;

  const dispatch = createEventDispatcher<{ ordered: void }>();
  const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
  const usual = plans.find((p) => p.popular)?.id ?? plans[0]?.id ?? '';

  interface Row { key: number; name: string; email: string; planId: string }
  let key = 0;
  const row = (planId = usual, email = '', name = ''): Row => ({ key: key++, name, email, planId });
  let rows: Row[] = [row()];
  let many = false;
  let list = '';
  let simType: 'esim' | 'physical' = 'esim';
  let ship = { ...lastAddress, postcode: lastAddress.postcode ?? '', country: lastAddress.country ?? '' };
  let busy = false;
  let error = '';
  /** Pressing the button twice is one order. */
  let cart = '';

  onMount(() => {
    cart = crypto.randomUUID();
    const kept = Object.entries(keptTeam()).filter(([planId]) => plans.some((p) => p.id === planId));
    if (kept.length) rows = kept.flatMap(([planId, n]) => Array.from({ length: Math.min(n, MOST) }, () => row(planId))).slice(0, MOST);
  });

  $: without = people.filter((p) => p.lines === 0 && !rows.some((r) => r.email.trim().toLowerCase() === p.email));
  $: can = simChoices(offer, rows.length, 0);
  $: if (!can.esim && can.card) simType = 'physical';
  else if (!can.card && can.esim) simType = 'esim';
  $: per = plans.map((p) => ({ ...p, n: rows.filter((r) => r.planId === p.id).length })).filter((p) => p.n > 0);
  $: post_ = simType === 'physical' ? (delivery ?? 0) : 0;
  $: total = per.reduce((sum, p) => sum + p.n * p.priceCents, 0) + post_;

  const empty = (r: Row) => !r.email.trim() && !r.name.trim();
  function add(more: Row[]) {
    // The first row is there to type in. When people come from a list it only gets in the way.
    rows = [...(rows.length === 1 && empty(rows[0]) && more.some((r) => r.email) ? [] : rows), ...more].slice(0, MOST);
  }
  /** “Sara Ahmed, sara@company.com”, “Sara <sara@company.com>”, a column from a spreadsheet, or only the address. */
  function readList() {
    const plan = rows[rows.length - 1]?.planId ?? usual;
    const found: Row[] = [];
    for (const line of list.split(/\r?\n/)) {
      const email = line.match(/[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}/)?.[0];
      if (!email) continue;
      found.push(row(plan, email, line.replace(email, '').replace(/[<>",;\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)));
    }
    if (!found.length) {
      error = $t('There’s no email address in that list.');
      return;
    }
    error = rows.length + found.length > MOST ? $t('One order takes {n} lines. You can order again after that.', { n: MOST }) : '';
    add(found);
    list = '';
    many = false;
  }

  async function order() {
    if (busy) return;
    busy = true;
    const res = await post<{ order: { id: string } }>(`/api/telebey/companies/${id}/lines`, {
      action: 'order', rows: rows.map((r) => ({ email: r.email.trim(), name: r.name.trim(), planId: r.planId })), simType,
      ...(simType === 'physical' ? { shipping: ship } : {}), cart, totalCents: total
    });
    error = res.error;
    if (!error && res.body.order) {
      dropTeam();
      error = cardPayments ? await payFor(res.body.order.id) : '';
      dispatch('ordered');
    }
    busy = false;
  }
</script>

<form class="order" on:submit|preventDefault={order}>
  <div class="left">
    <p>{$t('Who gets a line? Everybody finds it in their own account. Without an address it’s a spare one, that you give to somebody later.')}</p>
    <ul class:one={rows.length === 1}>
      {#each rows as r, i (r.key)}
        <li>
          <input class="input" autocomplete="off" maxlength="100" aria-label={$t('Name on line {n}', { n: i + 1 })} placeholder={$t('Name')} bind:value={r.name} />
          <input class="input mail" type="email" autocomplete="off" maxlength="200" aria-label={$t('Email address on line {n}', { n: i + 1 })} placeholder={$t('Email address')} bind:value={r.email} />
          <select class="input" aria-label={$t('Plan on line {n}', { n: i + 1 })} bind:value={r.planId}>{#each plans as p (p.id)}<option value={p.id}>{$t(p.name)}{$comma}{$t(p.dataLabel)}{$comma}&lrm;{usd(p.priceCents)}</option>{/each}</select>
          <button type="button" class="off" aria-label={$t('Remove line {n}', { n: i + 1 })} disabled={rows.length === 1} on:click={() => (rows = rows.filter((x) => x.key !== r.key))}>
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
          </button>
        </li>
      {/each}
    </ul>
    <div class="btn-row">
      <button type="button" class="btn btn--soft btn--small" disabled={rows.length >= MOST} on:click={() => add([row(rows[rows.length - 1]?.planId)])}>{$t('One more line')}</button>
      {#if !many}<button type="button" class="btn btn--soft btn--small" on:click={() => (many = true)}>{$t('Paste a list')}</button>{/if}
      {#if without.length > 0}<button type="button" class="btn btn--soft btn--small" on:click={() => add(without.map((p) => row(usual, p.email, p.name)))}>{$t('Everybody without a line ({n})', { n: without.length })}</button>{/if}
    </div>
    {#if many}
      <div class="many">
        <label class="field">{$t('One person on each row')}<textarea class="input" rows="5" bind:value={list} placeholder={'Sara Ahmed, sara@yourcompany.com\nOmar Haddad, omar@yourcompany.com'} dir="ltr"></textarea></label>
        <div class="btn-row">
          <button type="button" class="btn btn--small" disabled={!list.trim()} on:click={readList}>{$t('Add these people')}</button>
          <button type="button" class="btn btn--soft btn--small" on:click={() => (many = false)}>{$t('Go back')}</button>
        </div>
      </div>
    {/if}

    <fieldset>
      <legend>{$t('SIM card or eSIM?')}</legend>
      <div class="options">
        <label class:on={simType === 'esim'} class:out={!can.esim}><input type="radio" name="sim" value="esim" disabled={!can.esim} bind:group={simType} /><span><strong>{$t('eSIM')}</strong><small>{can.esim ? $t('A code in everybody’s own account. Nothing to send.') : $t('Out of stock right now.')}</small></span></label>
        <label class:on={simType === 'physical'} class:out={!can.card}><input type="radio" name="sim" value="physical" disabled={!can.card} bind:group={simType} /><span><strong>{$t('SIM card')}</strong><small>{can.card ? $t('All cards go to one address.') : $t('Out of stock right now.')}</small></span></label>
      </div>
    </fieldset>
    {#if simType === 'physical'}
      <fieldset>
        <legend>{$t('Where do the cards go?')}</legend>
        <div class="address">
          <label class="field">{$t('Full name')}<input class="input" autocomplete="name" required maxlength="100" bind:value={ship.name} /></label>
          <label class="field">{$t('Phone number')}<input class="input" type="tel" autocomplete="tel" required maxlength="40" bind:value={ship.phone} /></label>
          <label class="field wide">{$t('Address')}<input class="input" autocomplete="street-address" required maxlength="200" bind:value={ship.address} /></label>
          <label class="field">{$t('City')}<input class="input" autocomplete="address-level2" required maxlength="80" bind:value={ship.city} /></label>
          <label class="field">{$t('Postcode, if you have one')}<input class="input" autocomplete="postal-code" maxlength="20" bind:value={ship.postcode} /></label>
          <label class="field wide">{$t('Country')}<select class="input" required bind:value={ship.country}><option value="" disabled>{$t('Choose')}</option>{#each countries as c (c)}<option value={c}>{$t(c)}</option>{/each}</select></label>
        </div>
      </fieldset>
    {/if}
  </div>

  <aside class="form-panel">
    {#each per as p (p.id)}<div class="small"><span>{p.n} × {$t(p.name)}</span><span>{usd(p.n * p.priceCents)}</span></div>{/each}
    {#if simType === 'physical'}<div class="small"><span>{$t('Delivery')}</span><span>{delivery === null ? $t('Confirmed before you pay') : delivery === 0 ? $t('Free') : usd(delivery)}</span></div>{/if}
    <div class="sum"><span>{$t('Total')}</span><strong>{usd(total)}</strong></div>
    {#if rows.length > room}<p class="alert alert--err">{room < 1 ? $t('All your lines are in use. Message us for more.') : $t('You have room for {n} lines. Take some off this list, or message us for more.', { n: room })}</p>{/if}
    {#if error}<p class="alert alert--err" role="alert">{error}</p>{/if}
    <button type="submit" class="btn btn--wide" disabled={busy || rows.length > room || (!can.esim && !can.card)}>{busy ? $t('Placing order…') : cardPayments ? $t('Pay by card') : $t('Place order')}</button>
    <p class="fine">{cardPayments ? $t('You pay on Stripe’s secure page, in US dollars.') : $t('In US dollars. No payment is taken on this page.')}</p>
  </aside>
</form>

<style>
  .order { container-type: inline-size; display: grid; gap: 1.75rem; }
  .left { display: grid; gap: 1.25rem; min-width: 0; }
  ul { display: grid; gap: 0.6rem; margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: 1fr 1.25fr 1.25fr 44px; gap: 0.5rem; align-items: center; }
  .input { min-width: 0; }
  select.input { padding-inline-end: 0.3rem; text-overflow: ellipsis; }
  .off { display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: var(--r-s); background: none; color: var(--muted); }
  .off:hover { background: var(--pale); color: var(--error); }
  .one li { grid-template-columns: 1fr 1.25fr 1.25fr; }
  .one .off { display: none; }
  .many { display: grid; gap: 0.75rem; }
  fieldset { min-width: 0; margin: 0.5rem 0 0; padding: 0; border: 0; }
  legend { margin-bottom: 0.75rem; padding: 0; font-family: var(--font-display); font-weight: 800; font-size: 1.25rem; color: var(--ink); }
  .options, .address { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
  .options label { display: flex; gap: 0.75rem; align-items: flex-start; padding: 0.95rem 1rem; border: 1.5px solid var(--line); border-radius: var(--r-m); cursor: pointer; }
  .options label.on { border-color: var(--deep); background: var(--pale); }
  .options label.out { opacity: 0.6; cursor: default; }
  .options input { flex: none; width: 1.2rem; height: 1.2rem; margin: 0.2rem 0 0; accent-color: var(--deep); }
  .options strong, .options small { display: block; color: var(--ink); }
  .options small { font-size: 0.94rem; }
  .wide { grid-column: 1 / -1; }
  aside { display: grid; gap: 0.9rem; }
  .small, .sum { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; color: var(--ink); }
  .small span:last-child { text-align: end; }
  .sum { padding-top: 0.9rem; border-top: 1.5px solid var(--line); font-weight: 700; }
  .sum strong { font-family: var(--font-display); font-weight: 900; font-size: 2.1rem; line-height: 1; }
  @media (max-width: 640px) {
    li { grid-template-columns: 1fr 44px; padding-bottom: 0.85rem; border-bottom: 1.5px solid var(--line); }
    .one li { grid-template-columns: minmax(0, 1fr); padding: 0; border: 0; }
    li .input { grid-column: 1; }
    li .off { grid-column: 2; grid-row: 1; }
    .options, .address { grid-template-columns: minmax(0, 1fr); }
  }
</style>
