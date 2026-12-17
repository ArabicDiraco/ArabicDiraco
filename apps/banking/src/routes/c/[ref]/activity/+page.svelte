<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import Pager from '$lib/components/Pager.svelte';
  import { accountNumber, date } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';

  let { data } = $props();
  const t = $derived(translator(data.lang));
  const base = $derived(`/c/${data.customer.reference}/activity`);
</script>

<section class="ad-card edge">
  <h2>{t('activity.title')}</h2>
  <nav class="ad-tabs" aria-label={t('col.account')}>
    <a href={base} aria-current={data.accountId === '' ? 'page' : undefined}>{t('activity.allAccounts')}</a>
    {#each data.accounts as a}
      <a href={`${base}?account=${a.id}`} aria-current={data.accountId === a.id ? 'page' : undefined}>{a.currency} · {a.name}</a>
    {/each}
  </nav>
  {#if data.activity.items.length === 0}
    <p class="muted">{t('activity.empty')}</p>
  {:else}
    <div class="mk-table-wrap">
      <table class="mk-table">
        <thead>
          <tr><th>{t('col.date')}</th><th>{t('col.description')}</th><th>{t('col.kind')}</th><th>{t('col.account')}</th><th class="num">{t('col.amount')}</th><th class="num">{t('col.balance')}</th></tr>
        </thead>
        <tbody>
          {#each data.activity.items as line}
            <tr>
              <td class="muted">{date(line.postedAtUtc, data.lang)}</td>
              <td>
                {#if line.transferId}<a href={`/c/${data.customer.reference}/transfers/${line.transferId}`}>{line.description}</a>{:else}{line.description}{/if}
                <br /><small class="mono muted">{line.transactionReference}</small>
              </td>
              <td>{statusLabel(line.kind, data.lang)}</td>
              <td class="mono muted">{accountNumber(line.accountNumber)}</td>
              <td class="num"><Amount amount={line.amount} currency={line.currency} signed /></td>
              <td class="num"><Amount amount={line.balanceAfter} currency={line.currency} /></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
  <Pager current={data.activity.page} total={data.activity.total} size={data.activity.pageSize} />
</section>
