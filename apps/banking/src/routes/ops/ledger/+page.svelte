<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import FormMessage from '$lib/components/FormMessage.svelte';
  import Pager from '$lib/components/Pager.svelte';
  import Status from '$lib/components/Status.svelte';
  import { accountNumber, date } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';
  import type { Reconciliation } from '$lib/types';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const rec = $derived(form?.reconciliation as Reconciliation | undefined);
  const key = $derived((form?.key as string | undefined) ?? data.key);
  const v = $derived((form?.values ?? {}) as Record<string, string | undefined>);
</script>

<FormMessage {form} done={t('common.done')} />
<p class="ad-alert">{t('ops.makerChecker')}</p>

<div class="grid">
  <section class="ad-card">
    <h3>{t('ops.reconcile')}</h3>
    <form method="POST" action="?/reconcile"><button class="ad-btn">{t('ops.reconcile')}</button></form>
    {#if rec}
      <div class="stack" data-testid="reconciliation">
        <p class="ad-alert" class:ad-alert--ok={rec.balanced} class:ad-alert--error={!rec.balanced}>
          {rec.balanced ? t('ops.balanced') : t('ops.unbalanced')} · {date(rec.ranAtUtc, data.lang)}
        </p>
        <p class="muted num">{rec.accountsChecked} accounts · {rec.transactionsChecked} transactions · {rec.transfersChecked} transfers · {rec.railRecordsChecked} rail records</p>
        {#each rec.issues as i}<p class="ad-alert ad-alert--warn"><strong>{i.check}</strong> · {i.subject}: {i.detail}</p>{/each}
      </div>
    {/if}
  </section>
  <section class="ad-card">
    <h3>{t('ops.fund')}</h3>
    <form method="POST" action="?/fund" class="stack">
      <input type="hidden" name="key" value={key} />
      <label class="ad-field"><span>{t('account.number')}</span><input class="ad-input mono" name="accountNumber" required placeholder="ADC…" value={v.accountNumber ?? ''} /></label>
      <label class="ad-field"><span>{t('pay.amount')}</span><input class="ad-input num" name="amount" inputmode="decimal" required value={v.amount ?? ''} /></label>
      <label class="ad-field"><span>{t('col.description')}</span><input class="ad-input" name="description" maxlength="140" value={v.description ?? ''} /></label>
      <div><button class="ad-btn">{t('ops.fund')}</button></div>
    </form>
  </section>
</div>

<section class="ad-card edge">
  <h3>{t('ops.systemAccounts')}</h3>
  <div class="mk-table-wrap">
    <table class="mk-table">
      <thead><tr><th>{t('col.account')}</th><th>{t('col.status')}</th><th class="num">{t('account.ledger')}</th></tr></thead>
      <tbody>
        {#each data.systemAccounts as a}
          <tr>
            <td><a class="mono" href={`/ops/ledger?account=${a.number}`}>{a.number}</a><br /><small class="muted">{a.name}</small></td>
            <td><Status value={a.status} /></td>
            <td class="num"><Amount amount={a.balance.ledger} currency={a.currency} /></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<section class="ad-card edge">
  <div class="spread">
    <h3>{t('ops.postings')}{#if data.account} · <span class="mono">{data.account}</span>{/if}</h3>
    <form method="GET" class="row">
      <input class="ad-input mono" name="account" value={data.account} placeholder="ADC… / SYS-…" aria-label={t('col.account')} style="max-width: 16rem" />
      <button class="ad-btn ad-btn--outline ad-btn--sm">{t('common.search')}</button>
    </form>
  </div>
  <div class="mk-table-wrap">
    <table class="mk-table">
      <thead><tr><th>{t('col.date')}</th><th>{t('col.reference')}</th><th>{t('col.kind')}</th><th>{t('col.account')}</th><th class="num">{t('col.amount')}</th><th class="num">{t('col.balance')}</th></tr></thead>
      <tbody>
        {#each data.postings.items as p}
          <tr>
            <td class="muted">{date(p.postedAtUtc, data.lang)}</td>
            <td class="mono">{p.transactionReference}<br /><small class="muted">{p.description}</small></td>
            <td>{statusLabel(p.kind, data.lang)}</td>
            <td class="mono muted">{accountNumber(p.accountNumber)}</td>
            <td class="num"><Amount amount={p.amount} currency={p.currency} signed /></td>
            <td class="num"><Amount amount={p.balanceAfter} currency={p.currency} /></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <Pager current={data.postings.page} total={data.postings.total} size={data.postings.pageSize} />
</section>
