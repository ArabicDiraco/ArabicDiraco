<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import FormMessage from '$lib/components/FormMessage.svelte';
  import Pager from '$lib/components/Pager.svelte';
  import Status from '$lib/components/Status.svelte';
  import { accountNumber, date } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
</script>

<FormMessage {form} done={t('common.done')} />
<section class="ad-card edge">
  <nav class="ad-tabs">
    <a href="/ops/transfers" aria-current={data.status === '' ? 'page' : undefined}>{t('common.all')}</a>
    {#each data.statuses as s}<a href={`/ops/transfers?status=${s}`} aria-current={data.status === s ? 'page' : undefined}>{statusLabel(s, data.lang)}</a>{/each}
  </nav>
  <div class="mk-table-wrap">
    <table class="mk-table">
      <thead><tr><th>{t('col.reference')}</th><th>{t('col.type')}</th><th>{t('pay.from')}</th><th>{t('pay.toAccount')}</th><th>{t('col.status')}</th><th class="num">{t('col.amount')}</th><th></th></tr></thead>
      <tbody>
        {#each data.transfers.items as tr}
          <tr>
            <td class="mono">{tr.reference}<br /><small class="muted">{date(tr.createdAtUtc, data.lang)}</small></td>
            <td>{statusLabel(tr.type, data.lang)}{#if tr.rail}<br /><small class="mono muted">{tr.rail}</small>{/if}</td>
            <td class="mono muted">{accountNumber(tr.fromAccountNumber)}</td>
            <td>{tr.beneficiaryName ?? ''}<br /><small class="mono muted">{accountNumber(tr.toAccountNumber)}</small></td>
            <td><Status value={tr.status} />{#if tr.statusReason}<br /><small class="muted">{tr.statusReason}</small>{/if}</td>
            <td class="num"><Amount amount={tr.amount} currency={tr.currency} /></td>
            <td>
              {#if tr.type === 'external' && (tr.status === 'processing' || tr.status === 'completed')}
                <form method="POST" action="?/rail" class="row">
                  <input type="hidden" name="id" value={tr.id} />
                  <select class="ad-input" name="outcome" aria-label={t('ops.railOutcome')} style="max-width: 9rem">
                    {#if tr.status === 'processing'}<option value="completed">{statusLabel('completed', data.lang)}</option><option value="failed">{statusLabel('failed', data.lang)}</option>{/if}
                    {#if tr.status === 'completed'}<option value="returned">{statusLabel('returned', data.lang)}</option>{/if}
                  </select>
                  <button class="ad-btn ad-btn--outline ad-btn--sm" title={t('ops.railOutcome')}>{t('common.save')}</button>
                </form>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <Pager current={data.transfers.page} total={data.transfers.total} size={data.transfers.pageSize} />
</section>
