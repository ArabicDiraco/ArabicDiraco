<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import Pager from '$lib/components/Pager.svelte';
  import Status from '$lib/components/Status.svelte';
  import { date } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';

  let { data } = $props();
  const t = $derived(translator(data.lang));
  const base = $derived(`/c/${data.customer.reference}/transfers`);
</script>

<section class="ad-card edge">
  <div class="spread">
    <h2>{t('transfers.title')}</h2>
    <a class="ad-btn ad-btn--sm" href={`/c/${data.customer.reference}/pay`}>{t('nav.pay')}</a>
  </div>
  <nav class="ad-tabs">
    <a href={base} aria-current={data.status === '' ? 'page' : undefined}>{t('common.all')}</a>
    {#each data.statuses as s}
      <a href={`${base}?status=${s}`} aria-current={data.status === s ? 'page' : undefined}>{statusLabel(s, data.lang)}</a>
    {/each}
  </nav>
  {#if data.transfers.items.length === 0}
    <p class="muted">{t('transfers.empty')}</p>
  {:else}
    <div class="mk-table-wrap">
      <table class="mk-table">
        <thead>
          <tr><th>{t('col.date')}</th><th>{t('col.reference')}</th><th>{t('col.type')}</th><th>{t('col.description')}</th><th>{t('col.status')}</th><th class="num">{t('col.amount')}</th></tr>
        </thead>
        <tbody>
          {#each data.transfers.items as tr}
            <tr>
              <td class="muted">{date(tr.createdAtUtc, data.lang)}</td>
              <td><a class="mono" href={`${base}/${tr.id}`}>{tr.reference}</a></td>
              <td>{statusLabel(tr.type, data.lang)}</td>
              <td>{tr.beneficiaryName ?? tr.toAccountNumber ?? ''}{#if tr.description}<br /><small class="muted">{tr.description}</small>{/if}</td>
              <td><Status value={tr.status} />{#if tr.needsMyApproval}<br /><small class="muted">{t('transfers.needsApproval')}</small>{/if}</td>
              <td class="num"><Amount amount={tr.amount} currency={tr.currency} /></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
  <Pager current={data.transfers.page} total={data.transfers.total} size={data.transfers.pageSize} />
</section>
