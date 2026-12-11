<script lang="ts">
  import Pager from '$lib/components/Pager.svelte';
  import Status from '$lib/components/Status.svelte';
  import { date } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';

  let { data } = $props();
  const t = $derived(translator(data.lang));
</script>

<section class="ad-card edge">
  <form method="GET" class="row">
    <select class="ad-input" style="max-width: 12rem" name="status" aria-label={t('col.status')}>
      <option value="">{t('common.all')}</option>
      {#each data.statuses as s}<option value={s} selected={data.status === s}>{statusLabel(s, data.lang)}</option>{/each}
    </select>
    <select class="ad-input" style="max-width: 12rem" name="type" aria-label={t('col.type')}>
      <option value="">{t('common.all')}</option>
      {#each data.types as s}<option value={s} selected={data.type === s}>{s.toUpperCase().replace('_', ' ')}</option>{/each}
    </select>
    <button class="ad-btn ad-btn--outline">{t('common.search')}</button>
  </form>
  <div class="mk-table-wrap">
    <table class="mk-table">
      <thead><tr><th>{t('col.reference')}</th><th>{t('col.type')}</th><th>{t('col.customer')}</th><th>{t('col.description')}</th><th>{t('col.severity')}</th><th>{t('col.status')}</th><th>{t('col.created')}</th></tr></thead>
      <tbody>
        {#each data.cases.items as k}
          <tr>
            <td><a class="mono" href={`/ops/cases/${k.id}`}>{k.reference}</a></td>
            <td>{k.type.toUpperCase().replace('_', ' ')}</td>
            <td><a href={`/ops/customers/${k.customerReference}`}>{k.customerName}</a></td>
            <td>{k.reason}</td>
            <td><Status value={k.severity} /></td>
            <td><Status value={k.status} /></td>
            <td class="muted">{date(k.createdAtUtc, data.lang)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <Pager current={data.cases.page} total={data.cases.total} size={data.cases.pageSize} />
</section>
