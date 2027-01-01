<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { comma, date, l, t } from '$lib/i18n';
  import { payFor, post } from '$lib/post';
  import { gb } from '$lib/usage';
  import type { PageData } from '../../../routes/homenet/$types';
  import HomeOrder from './HomeOrder.svelte';

  /** One address of this customer, from the answer to the line that runs there. */
  export let home: PageData['homes'][number];
  export let data: PageData;

  let busy = false;
  let error = '';
  let planId = '';
  let ordered = false;

  $: line = home.line;
  $: order = home.order;
  $: title = [home.building, home.unit].filter(Boolean).join($comma);
  $: where = [$t(home.area), $t(home.city)].filter(Boolean).join($comma);
  $: company = data.companies.find((c) => c.id === home.businessId)?.name ?? '';
  $: unpaid = home.state === 'ordered' && order?.status === 'processing';
  $: paying = !!order && order.status === 'processing' && (data.paying.includes(order.id) || data.justPaid === order.id);
  /** Lines at another address, that can come along to this one. */
  $: movable = data.homes.filter((h) => h.id !== home.id && h.state === 'ordered' && h.line && h.businessId === home.businessId);
  $: if (!planId) planId = data.packages.find((p) => p.id === line?.planId)?.id ?? data.packages[0]?.id ?? '';

  async function act(url: string, body: unknown = {}): Promise<void> {
    if (busy) return;
    busy = true;
    error = (await post(url, body)).error;
    await invalidateAll();
    busy = false;
  }
  async function pay(orderId: string) {
    busy = true;
    error = await payFor(orderId);
    busy = false;
  }
  async function renew() {
    if (busy) return;
    busy = true;
    const res = await post<{ order: { id: string } }>('/api/telebey/plans/buy', { simId: line?.id, planId });
    error = res.error;
    busy = false;
    if (error || !res.body.order) return;
    if (data.cardPayments) await pay(res.body.order.id);
    else ordered = true;
  }
  const own = (body: unknown) => act(`/api/telebey/homenet/homes/${home.id}`, body);
  /** Somebody who gives up a place may not get it back. */
  const giveUp = () => { if (confirm($t('Give up your place? Somebody else can have it then.'))) void own({ action: 'leave' }); };
  const askAgain = () => act('/api/telebey/homenet', {
    country: home.country, city: home.city, area: home.area, kind: home.kind, building: home.building, unit: home.unit, ...(home.areaId ? { areaId: home.areaId } : {}), ...(home.businessId ? { businessId: home.businessId } : {})
  });
</script>

<article class="panel" id={home.id}>
  <div class="panel-head">
    <div>
      <h2><bdi>{title}</bdi></h2>
      <p class="muted">{where}{#if company}{$comma}{company}{/if}</p>
    </div>
  </div>

  {#if home.state === 'approved'}
    <p class="say">{$t('There’s a place for you here. We keep it until {date}.', { date: $date(home.heldUntil ?? '') })}</p>
    {#each movable as from (from.id)}
      <div class="alert ask">
        <p>{$t('Moving house? Take the line of {address} with you. Same SIM, same router, same days.', { address: from.building })}</p>
        <button type="button" class="btn btn--small" disabled={busy} on:click={() => own({ action: 'move', from: from.id })}>{$t('Move my line here')}</button>
      </div>
    {/each}
    {#if data.market.open}<HomeOrder {home} {data} on:ordered={() => invalidateAll()} />{/if}
    <p class="after"><button type="button" class="link" disabled={busy} on:click={giveUp}>{$t('I don’t need this place')}</button></p>
  {:else if home.state === 'waiting'}
    <p class="say">
      {#if home.reason === 'full'}{$t('Every place in {area} is taken. You’re in line: when somebody leaves, whoever asked first is next.', { area: $t(home.area) })}
      {:else}{$t('We’re not in {area} yet. You’re in line, and we tell you as soon as we can come.', { area: $t(home.area) })}{/if}
    </p>
    <button type="button" class="btn btn--soft btn--small" disabled={busy} on:click={giveUp}>{$t('Get out of line')}</button>
  {:else if home.state === 'check'}
    <p class="say">{$t('We want to look at this address ourselves. You don’t have to do anything, you hear from us.')}</p>
  {:else if home.state === 'refused'}
    <p class="say">{home.reason === 'area' ? $t('HomeNet doesn’t work in {area}.', { area: $t(home.area) }) : $t('We looked at it, and HomeNet can’t come to this address.')} {$t('A plan for your phone does. You can share it with your laptop.')}</p>
    <div class="btn-row">
      <a class="btn btn--small" href={$l('/plans')}>{$t('See plans')}</a>
      <button type="button" class="btn btn--soft btn--small" disabled={busy} on:click={() => own({ action: 'leave' })}>{$t('Remove this address')}</button>
    </div>
  {:else if home.state === 'ended'}
    <p class="say">{home.reason === 'held' ? $t('We kept a place for you, and that time is over.') : $t('The line at this address has ended.')} {$t('Still want HomeNet here? Check it again.')}</p>
    <div class="btn-row">
      <button type="button" class="btn btn--small" disabled={busy} on:click={askAgain}>{$t('Check this address again')}</button>
      {#if home.reason === 'held'}<button type="button" class="btn btn--soft btn--small" disabled={busy} on:click={() => own({ action: 'leave' })}>{$t('Remove this address')}</button>{/if}
    </div>
  {:else if paying}
    <p class="say">{$t('Thanks. Your payment can take a minute to show here.')}</p>
  {:else if unpaid && order}
    <p class="say">{data.cardPayments ? $t('Your order is saved. Pay it, and we send everything to this address.') : $t('We’ve got your order. You haven’t been charged yet. We’ll contact you about payment.')}</p>
    <div class="btn-row">
      {#if data.cardPayments}<button type="button" class="btn btn--small" disabled={busy} on:click={() => order && pay(order.id)}>{$t('Pay by card')}</button>{/if}
      <button type="button" class="btn btn--soft btn--small" disabled={busy} on:click={() => act(`/api/telebey/orders/${order?.id}/cancel`)}>{$t('Cancel order')}</button>
    </div>
  {:else if line && line.status === 'active'}
    <p class="say">
      {#if line.expired}{$t('Your plan ended on {date}. Renew it to get back online.', { date: $date(line.expiresAt ?? '') })}
      {:else if line.expiresAt}{$t('You’re online until {date}.', { date: $date(line.expiresAt) })}
      {:else}{$t('You’re online.')}{/if}
      {#if (line.limitMb ?? -1) > 0}{$t('{used} of {total} GB used', { used: gb(line.usedMb), total: gb(line.limitMb ?? 0) })}{/if}
    </p>
    {#if data.packages.length > 0}
      <form class="renew" on:submit|preventDefault={renew}>
        <label class="field">{$t('Renew with')}
          <select class="input" bind:value={planId}>{#each data.packages as p (p.id)}<option value={p.id}>{$t(p.name)}{$comma}{$t('{n} days', { n: p.days })}{$comma}&lrm;${(p.priceCents / 100).toFixed(2)}</option>{/each}</select>
        </label>
        <button type="submit" class="btn" disabled={busy}>{data.cardPayments ? $t('Pay by card') : $t('Order')}</button>
      </form>
      {#if ordered}<p class="alert alert--ok" role="status">{$t('We’ve got your order. You haven’t been charged yet. We’ll contact you about payment.')}</p>{/if}
    {/if}
    <p class="after"><a class="link" href={$l('/manage-data')}>{$t('Everything about this line')}</a></p>
  {:else if line && line.status === 'blocked'}
    <p class="say">{$t('This SIM is blocked. Message support to unblock it or get a new one.')}</p>
    <a class="btn btn--small" href={$l('/mail')}>{$t('Message support')}</a>
  {:else if line && line.status === 'pending'}
    <p class="say">{$t('We’re switching your line on. That can take a few minutes.')}</p>
  {:else if line}
    <p class="say">
      {$t('Your SIM is on its way.')}
      {#if order?.tracking}{$t('Track it with')} <bdi>{order.tracking}</bdi>.{/if}
      {$t('Put it in the router, plug that in near a window, and switch the SIM on.')}
    </p>
    <a class="btn btn--small" href={$l('/activate')}>{$t('Switch on')}</a>
  {:else}
    <p class="say">{$t('Your payment is in. We’re getting your SIM ready.')}</p>
    <a class="link" href={$l('/order-history')}>{$t('See my orders')}</a>
  {/if}
  {#if error}<p class="alert alert--err" role="alert">{error}</p>{/if}
</article>

<style>
  .panel-head { margin-bottom: 0.6rem; }
  h2 { overflow-wrap: anywhere; }
  .say { max-width: 44rem; margin-bottom: 1.1rem; font-size: 1.1rem; color: var(--ink); }
  .ask { display: flex; flex-wrap: wrap; gap: 0.75rem 1.25rem; align-items: center; justify-content: space-between; margin-bottom: 1.5rem; background: #fff1c4; color: var(--ink); font-weight: 400; }
  .ask p { flex: 1 1 18rem; }
  .renew { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; }
  .renew .field { flex: 1 1 14rem; max-width: 26rem; min-width: 0; }
  .after { margin-top: 1.1rem; }
  .after .link { padding: 0; border: 0; background: none; }
  .alert { margin-top: 1rem; }
</style>
