<script lang="ts">
  import { comma, date, l, t } from '$lib/i18n';
  import AccountShell from '$lib/components/AccountShell.svelte';
  import { ORDER_STATUS } from '$lib/orderStatus';
  import type { PageData } from './$types';

  export let data: PageData;
  const invoiced = (o: PageData['orders'][number]) => o.status === 'paid' || o.status === 'fulfilled' || o.refundedCents > 0;
</script>

<svelte:head><title>{$t('Bills | Telebey')}</title><meta name="robots" content="noindex" /></svelte:head>

{#if data.user}
  <AccountShell user={data.user}>
    <div class="panel">
      <div class="panel-head">
        <h2>{$t('Bills')}</h2>
        <a href={$l('/manage-data')} class="btn btn--small">{$t('Renew or change plan')}</a>
      </div>

      {#if data.orders.length === 0}
        <p class="muted">{$t('Your first bill appears here after you order a plan or device.')}</p>
      {:else}
        <div class="rows">
          {#each data.orders as inv (inv.id)}
            <article class="row">
              <div>
                <strong>{inv.id}</strong>
                <p class="fine">{$date(inv.createdAt)}{$comma}{inv.items.map((i) => $t(i.productName)).join($comma)}</p>
                {#if inv.refundedCents > 0}<p class="fine">{$t('Paid back')} <bdi>${(inv.refundedCents / 100).toFixed(2)}</bdi></p>{/if}
                {#if invoiced(inv)}<a class="link" href={$l(`/billing/${inv.id}`)}>{$t('Invoice')}</a>{/if}
              </div>
              <div class="row">
                <strong>${(inv.totalCents / 100).toFixed(2)} {inv.currency}</strong>
                <span class="status" class:status--ok={inv.status === 'paid' || inv.status === 'fulfilled'}>{inv.status === 'fulfilled' ? $t('Paid') : $t(ORDER_STATUS[inv.status])}</span>
              </div>
            </article>
          {/each}
        </div>
      {/if}
    </div>
  </AccountShell>
{:else}
  <div class="tb-container message">
    <img src="/stickers/paid.svg" alt="" />
    <h1>{$t('Bills')}</h1>
    <p>{$t('Sign in to see your bills.')}</p>
    <a href={$l('/login?next=/billing')} class="btn">{$t('Sign in')}</a>
  </div>
{/if}
