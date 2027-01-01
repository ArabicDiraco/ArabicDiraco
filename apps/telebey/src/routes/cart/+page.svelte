<script lang="ts">
  import { comma, l, t } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { goto, invalidateAll, replaceState } from '$app/navigation';
  import MarketNote from '$lib/components/MarketNote.svelte';
  import { simChoices } from '$lib/simChoice';
  import { cart } from '$lib/stores/shop';
  import type { PageData } from './$types';

  export let data: PageData;

  let placedOrderId = '';
  let payUrl = '';
  let payProblem = '';
  let ready = false;
  let checkoutError = '';
  let placing = false;
  let simType: 'physical' | 'esim' = 'physical';
  let ship = {
    name: data.lastAddress?.name ?? data.user?.displayName ?? '',
    phone: data.lastAddress?.phone ?? '',
    address: data.lastAddress?.address ?? '',
    city: data.lastAddress?.city ?? '',
    postcode: data.lastAddress?.postcode ?? '',
    country: data.lastAddress?.country ?? ''
  };

  // The cart is kept in the browser. All the server knows is what was just chosen.
  if (browser && data.add) cart.put(data.add);
  $: items = browser ? $cart : data.add ? [{ ...data.add, quantity: 1 }] : [];

  onMount(() => {
    ready = true;
    // Without this a reload would put it back after it was removed.
    if (data.add) setTimeout(() => replaceState(location.pathname, {}));
  });

  $: lines = items.map((i) => ({ ...i, unitPrice: data.catalogue[i.id]?.price ?? i.unitPrice, gone: !data.catalogue[i.id], sim: !!data.catalogue[i.id]?.sim, plan: !!data.catalogue[i.id]?.plan }));
  $: canOrder = !!data.user && data.market.open;
  $: anyGone = lines.some((l) => l.gone);
  $: simCount = lines.reduce((n, l) => n + (l.sim ? l.quantity : 0), 0);
  $: planCount = lines.reduce((n, l) => n + (l.plan ? l.quantity : 0), 0);
  $: can = simChoices(data.offer, planCount, simCount - planCount);
  $: simsGone = simCount > 0 && !can.esim && !can.card;
  $: if (!can.esim) simType = 'physical';
  else if (!can.card) simType = 'esim';
  $: needsPost = lines.some((l) => !l.sim) || (simCount > 0 && simType === 'physical');
  $: subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
  $: delivery = needsPost ? data.delivery : 0;
  $: total = subtotal + (delivery ?? 0);
  const usd = (c: number) => `$${(c / 100).toFixed(2)}`;

  async function checkout() {
    if (!lines.length || placing) return;
    if (!data.user) {
      goto($l('/login?next=/cart'));
      return;
    }
    checkoutError = '';
    placing = true;
    try {
      const res = await fetch('/api/telebey/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ cart: cart.number(), items: $cart.map(({ id, quantity }) => ({ id, quantity })), simType, shipping: needsPost ? ship : null, totalCents: total })
      });
      const body = await res.json();
      if (res.status === 401) {
        await goto($l('/login?next=/cart')); // signed out in the meantime
        return;
      }
      if (!res.ok) {
        checkoutError = $t(body?.error) || $t('We couldn’t place your order.');
        await invalidateAll(); // show today's prices and what is still there
        return;
      }
      if (data.cardPayments) {
        const pay = await fetch(`/api/telebey/orders/${body.order.id}/pay`, { method: 'POST' });
        const answer = await pay.json();
        if (pay.ok) payUrl = answer.url;
        else payProblem = $t(answer.error);
      }
      cart.clear();
      scrollTo({ top: 0, behavior: 'instant' });
      if (payUrl) location.href = payUrl;
      else placedOrderId = body.order.id;
    } catch {
      checkoutError = $t('We couldn’t reach Telebey. Check your connection and try again.');
    } finally {
      placing = false;
    }
  }
</script>

<svelte:head>
  <title>{$t('Cart | Telebey')}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

{#if placedOrderId}
  <div class="tb-container message" role="status">
    <img src="/stickers/yalla.svg" alt="" />
    <h1>{$t('We’ve got your order')}</h1>
    <p>{payProblem || $t('Your order number is {id}. You haven’t been charged yet. We’ll contact you about payment, then send your order.', { id: placedOrderId })}</p>
    <div class="btn-row"><a href={$l('/order-history')} class="btn">{$t('See my orders')}</a></div>
  </div>
{:else if payUrl}
  <div class="tb-container message" role="status">
    <img src="/stickers/yalla.svg" alt="" />
    <h1>{$t('Opening the payment page')}</h1>
    <p>{$t('Your order is saved.')}</p>
    <div class="btn-row"><a href={payUrl} class="btn">{$t('Go to payment')}</a></div>
  </div>
{:else if !browser && !data.add}
  <div class="tb-container cart" aria-busy="true">
    <div>
      <h1>{$t('Cart')}</h1>
      <div class="ghost"></div>
    </div>
  </div>
{:else if lines.length === 0}
  <div class="tb-container message">
    <img src="/stickers/one-percent.svg" alt="" />
    <h1>{$t('Your cart is empty')}</h1>
    <p>{$t('Start with a plan. Your SIM comes with it.')}</p>
    <div class="btn-row">
      <a href={$l('/plans')} class="btn">{$t('See plans')}</a>
      <a href={$l('/shop')} class="btn btn--soft">{$t('Open the shop')}</a>
    </div>
  </div>
{:else}
  <form class="tb-container cart" on:submit|preventDefault={checkout}>
    <div class="left">
      <div>
        <h1>{$t('Cart')}</h1>
        <div class="market"><MarketNote /></div>
        <div class="rows items">
          {#each lines as item (item.id)}
            <article>
              {#if item.image}<img src={item.image} alt="" width="88" height="88" />{/if}
              <div class="info">
                <h2>{$t(item.productName)}</h2>
                <p>{$t(item.variantName)}{$comma}<bdi>{usd(item.unitPrice)}</bdi></p>
                {#if item.gone}<p class="gone">{$t('No longer sold. Remove it to continue.')}</p>{/if}
                <button type="button" class="remove" aria-label={$t('Remove {productName}', { productName: $t(item.productName) })} on:click={() => cart.remove(item.id)}>{$t('Remove')}</button>
              </div>
              <div class="qty">
                <button type="button" aria-label={$t('One less {productName}', { productName: $t(item.productName) })} disabled={item.quantity <= 1} on:click={() => cart.setQuantity(item.id, item.quantity - 1)}>−</button>
                <span>{item.quantity}</span>
                <button type="button" aria-label={$t('One more {productName}', { productName: $t(item.productName) })} disabled={item.quantity >= 99} on:click={() => cart.setQuantity(item.id, item.quantity + 1)}>+</button>
              </div>
              <strong class="line">{usd(item.unitPrice * item.quantity)}</strong>
            </article>
          {/each}
        </div>
      </div>

      {#if canOrder && simCount > 0 && can.esim && can.card}
        <fieldset>
          <legend>{$t('How do you want your SIM?')}</legend>
          <div class="options">
            <label class:on={simType === 'physical'}>
              <input type="radio" name="sim" value="physical" bind:group={simType} />
              <span><strong>{$t('SIM card by post')}</strong><small>{$t('Works in any unlocked phone')}</small></span>
            </label>
            <label class:on={simType === 'esim'}>
              <input type="radio" name="sim" value="esim" bind:group={simType} />
              <span><strong>{$t('eSIM')}</strong><small>{$t('A code to scan, no waiting for the post')}</small></span>
            </label>
          </div>
        </fieldset>
      {/if}

      {#if canOrder && simCount > 0 && can.esim && !can.card}
        <div>
          <h2>{$t('You get an eSIM')}</h2>
          <p>{$t('That’s a code you scan, so there’s no waiting for the post. Check first that your phone takes one.')} <a class="link" href={$l('/help')}>{$t('How to check')}</a></p>
        </div>
      {/if}

      {#if canOrder && needsPost && !simsGone}
        <fieldset>
          <legend>{$t('Where should we send it?')}</legend>
          <div class="address">
            <label class="field">{$t('Full name')}<input class="input" autocomplete="name" required maxlength="100" bind:value={ship.name} /></label>
            <label class="field">{$t('Phone number')}<input class="input" type="tel" autocomplete="tel" required maxlength="40" bind:value={ship.phone} /></label>
            <label class="field wide">{$t('Address')}<input class="input" autocomplete="street-address" required maxlength="300" bind:value={ship.address} /></label>
            <label class="field">{$t('City')}<input class="input" autocomplete="address-level2" required maxlength="100" bind:value={ship.city} /></label>
            <label class="field">{$t('Postcode, if you have one')}<input class="input" autocomplete="postal-code" maxlength="20" bind:value={ship.postcode} /></label>
            <label class="field wide">{$t('Country')}<input class="input" list="countries" autocomplete="country-name" required maxlength="60" bind:value={ship.country} /></label>
            <datalist id="countries">{#each data.countries as c}<option value={c}></option>{/each}</datalist>
          </div>
        </fieldset>
      {/if}
    </div>

    <aside class="form-panel">
      <div class="small"><span>{$t('Items')}</span><span>{usd(subtotal)}</span></div>
      {#if needsPost}
        <div class="small"><span>{$t('Delivery')}</span><span>{data.delivery === null ? $t('Confirmed before you pay') : data.delivery === 0 ? $t('Free') : usd(data.delivery)}</span></div>
      {/if}
      <div class="sum"><span>{$t('Total')}</span><strong>{usd(total)}</strong></div>
      {#if simsGone}<p class="alert alert--err" role="alert">{$t('We’re out of these SIMs right now.')}</p>{/if}
      {#if checkoutError}<p class="alert alert--err" role="alert">{checkoutError}</p>{/if}
      {#if data.market.open}
        <button type="submit" class="btn btn--wide" disabled={!ready || placing || anyGone || simsGone}>
          {placing ? $t('Placing order…') : !data.user ? $t('Sign in to order') : data.cardPayments ? $t('Pay by card') : $t('Place order')}
        </button>
      {:else}
        <a class="btn btn--wide" href={$l('/waitlist')}>{$t('Tell me when I can order')}</a>
      {/if}
      <p class="fine">{data.cardPayments && data.market.open ? $t('You pay on Stripe’s secure page, in US dollars.') : $t('In US dollars. No payment is taken on this page.')}</p>
    </aside>
  </form>
{/if}

<style>
  .cart { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: clamp(1.5rem, 5vw, 4rem); padding-block: clamp(2rem, 5vw, 3.5rem) 5rem; align-items: start; }
  .left { display: grid; gap: 2.5rem; min-width: 0; }
  .items { margin-top: 1.75rem; }
  .ghost { height: 7.5rem; margin-top: 1.75rem; border-radius: var(--r-m); background: var(--pale); }
  .market { margin-top: 1.25rem; }
  .left h2 { font-size: 1.5rem; margin-bottom: 0.4rem; }
  article { display: flex; align-items: center; gap: 1.1rem; }
  article img { width: 88px; height: 88px; border-radius: var(--r-m); object-fit: cover; }
  .info { flex: 1; min-width: 0; }
  .left .info h2 { margin: 0; font-size: 1.25rem; }
  .gone { color: var(--error); font-weight: 600; }
  .remove { padding: 0.3rem 0; border: 0; background: none; color: var(--deep); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
  .qty { display: flex; align-items: center; }
  .qty button { width: 44px; height: 44px; border: 0; border-radius: var(--r-s); background: var(--pale); color: var(--ink); font-size: 1.35rem; font-weight: 700; line-height: 1; }
  .qty button:disabled { opacity: 0.45; cursor: default; }
  .qty span { min-width: 2.5rem; text-align: center; font-weight: 700; color: var(--ink); }
  .line { min-width: 5.5rem; text-align: end; color: var(--ink); }
  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
  legend { margin-bottom: 1rem; padding: 0; font-family: var(--font-display); font-weight: 800; font-size: 1.5rem; color: var(--ink); }
  .options, .address { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  .options label { display: flex; gap: 0.75rem; align-items: flex-start; padding: 1rem; border: 1.5px solid var(--line); border-radius: var(--r-m); cursor: pointer; }
  .options label.on { border-color: var(--deep); background: var(--pale); }
  .options input { width: 1.2rem; height: 1.2rem; margin: 0.2rem 0 0; accent-color: var(--deep); }
  .options strong, .options small { display: block; color: var(--ink); }
  .options small { font-size: 0.94rem; }
  .wide { grid-column: 1 / -1; }
  aside { display: grid; gap: 1rem; }
  .small, .sum { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; color: var(--ink); }
  .small span:last-child { text-align: end; }
  .sum { padding-top: 1rem; border-top: 1.5px solid var(--line); font-weight: 700; }
  .sum strong { font-family: var(--font-display); font-weight: 900; font-size: 2.3rem; line-height: 1; letter-spacing: -0.02em; }
  @media (max-width: 900px) { .cart { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 560px) { article { flex-wrap: wrap; } .info { flex-basis: 55%; } .line { margin-inline-start: auto; } .options, .address { grid-template-columns: minmax(0, 1fr); } }
</style>
