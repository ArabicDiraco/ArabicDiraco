<script lang="ts">
  import { comma, date, l, t } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { goto, invalidateAll } from '$app/navigation';
  import AccountShell from '$lib/components/AccountShell.svelte';
  import { ORDER_STATUS } from '$lib/orderStatus';
  import type { PageData } from './$types';

  export let data: PageData;

  // A payment is usually in at once. When it isn't, this page keeps looking for two minutes.
  onMount(() => {
    let left = 30;
    let timer: ReturnType<typeof setTimeout>;
    const again = async () => {
      if (!data.orders.some((o) => o.paying) || left-- <= 0) return;
      await invalidateAll().catch(() => {});
      timer = setTimeout(again, 4000);
    };
    timer = setTimeout(again, 4000);
    return () => clearTimeout(timer);
  });

  let busy = '';
  let error = '';

  async function send(id: string, action: 'pay' | 'cancel') {
    if (busy) return;
    if (action === 'cancel' && !confirm($t('Cancel this order?'))) return;
    busy = id;
    error = '';
    try {
      const res = await fetch(`/api/telebey/orders/${id}/${action}`, { method: 'POST' });
      const body = await res.json();
      if (res.status === 401) await goto($l('/login?next=/order-history'));
      else if (!res.ok) error = $t(body.error);
      else if (action === 'pay') location.href = body.url;
      else await invalidateAll();
    } catch {
      error = $t('We couldn’t reach Telebey. Check your connection and try again.');
    } finally {
      busy = '';
    }
  }
</script>

<svelte:head><title>{$t('Orders | Telebey')}</title><meta name="robots" content="noindex" /></svelte:head>

{#if data.user}
  <AccountShell user={data.user}>
    <div class="panel">
      <div class="panel-head">
        <h2>{$t('Orders')}</h2>
        <a href={$l('/plans')} class="btn btn--small">{$t('See plans')}</a>
      </div>
      {#if data.justPaid && data.justPaid.status !== 'cancelled'}<p class="alert alert--ok" role="status">{data.justPaid.status === 'processing' ? $t('Thanks. Your payment can take a minute to show here.') : $t('Thanks. Your payment is in.')}</p>{/if}
      {#if error}<p class="alert alert--err" role="alert">{error}</p>{/if}

      {#if data.orders.length === 0}
        <p class="muted">{$t('No orders yet. Plans and devices you order appear here.')}</p>
      {:else}
        <div class="rows">
          {#each data.orders as order (order.id)}
            <article>
              <div class="row">
                <strong>{order.id}</strong>
                <span class="status" class:status--ok={order.status === 'paid' || order.status === 'fulfilled'}>{order.paying ? $t('Checking your payment') : $t(ORDER_STATUS[order.status])}</span>
              </div>
              <p class="fine">{$date(order.createdAt)}{#if order.company}{$comma}{$t('For {company}', { company: order.company })}{/if}</p>
              <ul>
                {#each order.items as i}
                  <li><span>{i.quantity} × {$t(i.productName)}{$comma}{$t(i.variantName)}</span><span>${((i.unitPrice * i.quantity) / 100).toFixed(2)}</span></li>
                {/each}
              </ul>
              <p class="total"><span>{$t('Total')}</span><strong>${(order.totalCents / 100).toFixed(2)}</strong></p>
              {#if order.shipping}<p class="fine">{$t('To {name}, {address}, {city}, {country}', { name: order.shipping.name, address: order.shipping.address, city: order.shipping.city, country: order.shipping.country })}</p>{/if}
              {#if order.tracking}<p>{$t('Tracking:')} <strong>{order.tracking}</strong></p>{/if}
              {#if order.paying && order.id !== data.justPaid?.id}<p>{$t('Your payment is on its way. We’ll tell you when it’s in.')}</p>{/if}
              <div class="btn-row">
                {#if order.canPay}<button type="button" class="btn btn--small" disabled={busy === order.id} on:click={() => send(order.id, 'pay')}>{$t('Pay by card')}</button>{/if}
                {#if order.toActivate}<a class="btn btn--small" href={$l('/activate')}>{$t('Switch on your SIM')}</a>{/if}
                {#if order.status === 'processing' && !order.paying}<button type="button" class="btn btn--soft btn--small" disabled={busy === order.id} on:click={() => send(order.id, 'cancel')}>{$t('Cancel order')}</button>{/if}
              </div>
            </article>
          {/each}
        </div>
      {/if}
    </div>
  </AccountShell>
{:else}
  <div class="tb-container message">
    <img src="/stickers/landed.svg" alt="" />
    <h1>{$t('Orders')}</h1>
    <p>{$t('Sign in to see your orders.')}</p>
    <a href={$l('/login?next=/order-history')} class="btn">{$t('Sign in')}</a>
  </div>
{/if}

<style>
  ul { margin: 0.8rem 0 0; padding: 0; list-style: none; }
  li, .total { display: flex; justify-content: space-between; gap: 1rem; }
  .total { margin: 0.4rem 0 0.6rem; color: var(--ink); }
  .btn-row:empty { display: none; }
  .btn-row { margin-top: 0.9rem; }
  .alert { margin-bottom: 1rem; }
</style>
