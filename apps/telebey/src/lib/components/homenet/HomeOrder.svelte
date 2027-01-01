<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { comma, t } from '$lib/i18n';
  import { payFor, post } from '$lib/post';
  import type { PageData } from '../../../routes/homenet/$types';
  import { speedLine } from './speed';

  /** Everything for one address in one go: the package, a router if they need one, and who opens the door. */
  export let home: PageData['homes'][number];
  export let data: PageData;

  const dispatch = createEventDispatcher<{ ordered: void }>();
  const usd = (cents: number) => `$${(cents / 100).toFixed(2).replace(/\.00$/, '')}`;

  let planId = (data.packages.find((p) => p.popular) ?? data.packages[0])?.id ?? '';
  let routerId = data.routers[0]?.id ?? '';
  let name = data.contact.name;
  let phone = data.contact.phone;
  let postcode = '';
  let busy = false;
  let error = '';

  $: plan = data.packages.find((p) => p.id === planId) ?? data.packages[0];
  $: router = data.routers.find((r) => r.id === routerId);
  $: total = (plan?.priceCents ?? 0) + (router?.priceCents ?? 0) + (data.delivery ?? 0);

  async function order() {
    if (busy) return;
    busy = true;
    error = '';
    const res = await post<{ order: { id: string } }>('/api/telebey/homenet/order', { homeId: home.id, planId, ...(router ? { routerId } : {}), name: name.trim(), phone: phone.trim(), postcode: postcode.trim(), totalCents: total });
    if (res.error || !res.body.order) {
      error = res.error;
      busy = false;
      return;
    }
    if (data.cardPayments) error = await payFor(res.body.order.id);
    busy = false;
    dispatch('ordered');
  }
</script>

<form class="order" on:submit|preventDefault={order}>
  <div class="left">
    <fieldset>
      <legend>{$t('Choose your package')}</legend>
      <div class="options">
        {#each data.packages as p (p.id)}
          <label class:on={planId === p.id}>
            <input type="radio" name="package-{home.id}" value={p.id} bind:group={planId} />
            <span>
              <strong>{$t(p.name)}</strong>
              <small>{p.speed ? speedLine($t, p.speed) : $t(p.description)}</small>
              <small><bdi>{$t(p.dataLabel)}</bdi>{$comma}{$t('{n} days', { n: p.days })}</small>
            </span>
            <b><bdi>{usd(p.priceCents)}</bdi></b>
          </label>
        {/each}
      </div>
    </fieldset>
    <fieldset>
      <legend>{$t('Do you need a router?')}</legend>
      <div class="options">
        {#each data.routers as r (r.id)}
          <label class:on={routerId === r.id}>
            <input type="radio" name="router-{home.id}" value={r.id} bind:group={routerId} />
            <span><strong>{$t(r.name)}</strong><small>{$t('Comes with your SIM. You buy it once.')}</small></span>
            <b><bdi>{usd(r.priceCents)}</bdi></b>
          </label>
        {/each}
        <label class:on={!routerId}>
          <input type="radio" name="router-{home.id}" value="" bind:group={routerId} />
          <span><strong>{$t('I have a 5G router')}</strong><small>{$t('It has to take a SIM, and not be locked to another network.')}</small></span>
        </label>
      </div>
      {#if data.routers.length === 0}<p class="fine">{$t('Our own routers are sold out right now.')}</p>{/if}
    </fieldset>
    <fieldset>
      <legend>{$t('Who takes it in?')}</legend>
      <div class="who">
        <label class="field">{$t('Full name')}<input class="input" autocomplete="name" required maxlength="100" bind:value={name} /></label>
        <label class="field">{$t('Phone number')}<input class="input" type="tel" autocomplete="tel" required maxlength="40" bind:value={phone} /></label>
        <label class="field">{$t('Postcode, if you have one')}<input class="input" autocomplete="postal-code" maxlength="20" bind:value={postcode} /></label>
      </div>
    </fieldset>
  </div>
  <aside class="form-panel">
    {#if plan}<div class="small"><span>{$t(plan.name)}</span><span>{usd(plan.priceCents)}</span></div>{/if}
    {#if router}<div class="small"><span>{$t(router.name)}</span><span>{usd(router.priceCents)}</span></div>{/if}
    <div class="small"><span>{$t('Delivery')}</span><span>{data.delivery === null ? $t('Confirmed before you pay') : data.delivery === 0 ? $t('Free') : usd(data.delivery)}</span></div>
    <div class="sum"><span>{$t('Total')}</span><strong>{usd(total)}</strong></div>
    {#if error}<p class="alert alert--err" role="alert">{error}</p>{/if}
    <button type="submit" class="btn btn--wide" disabled={busy}>{busy ? $t('Placing order…') : data.cardPayments ? $t('Pay by card') : $t('Place order')}</button>
    <p class="fine">{$t('It doesn’t renew by itself. You pay again when you want to go on.')} {data.cardPayments ? $t('You pay on Stripe’s secure page, in US dollars.') : $t('In US dollars. No payment is taken on this page.')}</p>
  </aside>
</form>

<style>
  .order { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: clamp(1.5rem, 4vw, 2.75rem); align-items: start; }
  .left { display: grid; gap: 1.75rem; min-width: 0; }
  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
  legend { margin-bottom: 0.75rem; padding: 0; font-family: var(--font-display); font-weight: 800; font-size: 1.3rem; color: var(--ink); }
  .options { display: grid; gap: 0.6rem; }
  .options label { display: grid; grid-template-columns: auto 1fr auto; gap: 0.75rem; align-items: start; padding: 0.95rem 1rem; border: 1.5px solid var(--line); border-radius: var(--r-m); cursor: pointer; }
  .options label.on { border-color: var(--deep); background: var(--pale); }
  .options input { width: 1.2rem; height: 1.2rem; margin: 0.2rem 0 0; accent-color: var(--deep); }
  strong, small { display: block; color: var(--ink); }
  small { font-size: 0.94rem; }
  .options b { font-family: var(--font-display); font-weight: 900; font-size: 1.45rem; line-height: 1.2; color: var(--ink); }
  .who { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  aside { display: grid; gap: 0.9rem; }
  .small, .sum { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; color: var(--ink); }
  .small span:last-child { text-align: end; }
  .sum { padding-top: 0.9rem; border-top: 1.5px solid var(--line); font-weight: 700; }
  .sum strong { font-family: var(--font-display); font-weight: 900; font-size: 2.1rem; line-height: 1; }
  .fine { margin-top: 0.5rem; }
  aside .fine { margin-top: 0; }
  @media (max-width: 900px) { .order { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 560px) { .who { grid-template-columns: minmax(0, 1fr); } }
</style>
