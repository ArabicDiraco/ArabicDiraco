<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import FormMessage from '$lib/components/FormMessage.svelte';
  import Status from '$lib/components/Status.svelte';
  import { accountNumber, date } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const tr = $derived(data.transfer);
</script>

<section class="ad-card edge" style="max-width: 46rem">
  <a class="muted" href={`/c/${data.customer.reference}/transfers`}>← {t('transfers.title')}</a>
  {#if data.created && !form}<p class="ad-alert ad-alert--ok" role="status">{t('pay.sent')}</p>{/if}
  <FormMessage {form} done={t('common.done')} />
  <div class="spread">
    <div>
      <p class="ad-kicker">{statusLabel(tr.type, data.lang)} · <span class="mono">{tr.reference}</span></p>
      <span class="big"><Amount amount={tr.amount} currency={tr.currency} /></span>
    </div>
    <Status value={tr.status} />
  </div>
  {#if tr.statusReason}<p class="ad-alert">{tr.statusReason}</p>{/if}
  <dl class="facts">
    <dt>{t('pay.from')}</dt><dd class="mono">{accountNumber(tr.fromAccountNumber)}</dd>
    {#if tr.beneficiaryName}<dt>{t('pay.beneficiary')}</dt><dd>{tr.beneficiaryName}</dd>{/if}
    {#if tr.toAccountNumber}<dt>{t('pay.toAccount')}</dt><dd class="mono">{accountNumber(tr.toAccountNumber)}</dd>{/if}
    <dt>{t('transfers.credit')}</dt><dd><Amount amount={tr.creditAmount} currency={tr.creditCurrency} /></dd>
    {#if tr.fxRate}<dt>{t('pay.rate')}</dt><dd class="num">{tr.fxRate}</dd>{/if}
    <dt>{t('pay.fee')}</dt><dd><Amount amount={tr.fee} currency={tr.currency} /></dd>
    {#if tr.description}<dt>{t('pay.description')}</dt><dd>{tr.description}</dd>{/if}
    {#if tr.rail}<dt>{t('transfers.rail')}</dt><dd class="mono">{tr.rail} · {tr.providerReference}</dd>{/if}
    <dt>{t('col.created')}</dt><dd>{date(tr.createdAtUtc, data.lang)}</dd>
  </dl>

  {#if tr.needsMyApproval}
    <form method="POST" class="stack ad-band">
      <p><strong>{t('transfers.needsApproval')}</strong></p>
      <label class="ad-field"><span>{t('transfers.note')}</span><input class="ad-input" name="note" maxlength="500" /></label>
      <div class="row">
        <button class="ad-btn" formaction="?/approve">{t('transfers.approve')}</button>
        <button class="ad-btn ad-btn--danger" formaction="?/reject">{t('transfers.reject')}</button>
      </div>
    </form>
  {/if}
  {#if tr.canCancel}
    <form method="POST" action="?/cancel"><button class="ad-btn ad-btn--outline">{t('transfers.cancel')}</button></form>
  {/if}

  <h3>{t('transfers.history')}</h3>
  <ol class="history">
    {#each tr.history as h}
      <li>
        <span class="muted">{date(h.atUtc, data.lang)}</span>
        <span>{statusLabel(h.fromStatus, data.lang)} → <strong>{statusLabel(h.toStatus, data.lang)}</strong></span>
        {#if h.reason}<small class="muted">{h.reason}</small>{/if}
      </li>
    {/each}
  </ol>
</section>

<style>
  .history {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  .history li {
    display: flex;
    flex-direction: column;
    padding-inline-start: 0.875rem;
    border-inline-start: 2px solid var(--ad-line);
  }
</style>
