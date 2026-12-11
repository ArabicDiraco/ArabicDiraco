<script lang="ts">
  import Pager from '$lib/components/Pager.svelte';
  import Status from '$lib/components/Status.svelte';
  import { day } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';

  let { data } = $props();
  const t = $derived(translator(data.lang));
</script>

<section class="ad-card edge">
  <form method="GET" class="row">
    <input class="ad-input" style="max-width: 22rem" name="search" value={data.search} placeholder={t('ops.searchPlaceholder')} aria-label={t('common.search')} />
    <select class="ad-input" style="max-width: 12rem" name="status" aria-label={t('col.status')}>
      <option value="">{t('common.all')}</option>
      {#each data.statuses as s}<option value={s} selected={data.status === s}>{statusLabel(s, data.lang)}</option>{/each}
    </select>
    <button class="ad-btn ad-btn--outline">{t('common.search')}</button>
  </form>
  <div class="mk-table-wrap">
    <table class="mk-table">
      <thead><tr><th>{t('col.customer')}</th><th>{t('col.type')}</th><th>{t('col.status')}</th><th>{t('overview.verification')}</th><th>{t('col.risk')}</th><th>{t('col.created')}</th></tr></thead>
      <tbody>
        {#each data.customers.items as c}
          <tr>
            <td><a href={`/ops/customers/${c.reference}`}>{c.displayName}</a><br /><small class="mono muted">{c.reference} · {c.email}</small></td>
            <td>{statusLabel(c.type, data.lang)}</td>
            <td><Status value={c.status} /></td>
            <td><Status value={c.verificationStatus} /></td>
            <td><Status value={c.riskRating} /> <span class="muted num">{c.riskScore}</span></td>
            <td class="muted">{day(c.createdAtUtc, data.lang)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <Pager current={data.customers.page} total={data.customers.total} size={data.customers.pageSize} />
</section>
