<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import FormMessage from '$lib/components/FormMessage.svelte';
  import Status from '$lib/components/Status.svelte';
  import { accountNumber, date } from '$lib/format';
  import { translator } from '$lib/i18n';
  import { CURRENCIES } from '$lib/types';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const o = $derived(data.overview);
  const base = $derived(`/c/${o.customer.reference}`);
</script>

{#if o.pendingApprovals > 0}
  <a class="ad-alert ad-alert--warn" href={`${base}/transfers?status=pending_approval`}>
    {t('overview.pending')}: <strong>{o.pendingApprovals}</strong>
  </a>
{/if}

<section class="ad-band totals" aria-label={t('overview.total')}>
  <p class="ad-kicker">{t('overview.total')}</p>
  <div class="row">
    {#each o.totals as total}
      <span class="big"><Amount amount={total.available} currency={total.currency} /></span>
    {/each}
  </div>
</section>

<section class="stack">
  <h2>{t('overview.accounts')}</h2>
  <div class="grid">
    {#each o.accounts as a}
      <a class="ad-card" href={`${base}/accounts/${a.id}`} data-testid="account-card">
        <div class="spread">
          <p class="ad-kicker">{a.name} · {a.currency}</p>
          {#if a.status !== 'active'}<Status value={a.status} />{/if}
        </div>
        <span class="big"><Amount amount={a.balance.available} currency={a.currency} /></span>
        <p class="mono muted">{accountNumber(a.number)}</p>
        {#if a.balance.held !== '0.00' && a.balance.held !== '0'}
          <p class="muted">{t('account.held')}: <Amount amount={a.balance.held} currency={a.currency} /></p>
        {/if}
      </a>
    {/each}
  </div>
  <details class="ad-band">
    <summary>{t('overview.openAccount')}</summary>
    <FormMessage {form} done={t('common.done')} />
    <form method="POST" action="?/open" class="form-grid" style="margin-top: 1rem">
      <label class="ad-field">
        <span>{t('account.currency')}</span>
        <select class="ad-input" name="currency">{#each CURRENCIES as c}<option>{c}</option>{/each}</select>
      </label>
      <label class="ad-field"><span>{t('account.name')}</span><input class="ad-input" name="name" maxlength="60" /></label>
      <div style="align-self: end"><button class="ad-btn">{t('account.open')}</button></div>
    </form>
  </details>
</section>

<section class="ad-card edge">
  <div class="spread">
    <h2>{t('overview.recent')}</h2>
    <a href={`${base}/activity`}>{t('nav.activity')} →</a>
  </div>
  {#if o.recent.length === 0}
    <p class="muted">{t('activity.empty')}</p>
  {:else}
    <div class="mk-table-wrap">
      <table class="mk-table">
        <thead><tr><th>{t('col.date')}</th><th>{t('col.description')}</th><th class="num">{t('col.amount')}</th></tr></thead>
        <tbody>
          {#each o.recent as line}
            <tr>
              <td class="muted">{date(line.postedAtUtc, data.lang)}</td>
              <td>{line.description}<br /><small class="mono muted">{line.transactionReference}</small></td>
              <td class="num"><Amount amount={line.amount} currency={line.currency} signed /></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

<style>
  .totals .row {
    gap: 1.5rem;
  }
  summary {
    cursor: pointer;
    font-weight: 600;
  }
</style>
