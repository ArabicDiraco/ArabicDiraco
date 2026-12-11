<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import Status from '$lib/components/Status.svelte';
  import { accountNumber, date } from '$lib/format';
  import { translator } from '$lib/i18n';

  let { data } = $props();
  const t = $derived(translator(data.lang));
  const s = $derived(data.statement);
  const a = $derived(s.account);
  const csv = $derived(`/c/${data.customer.reference}/accounts/${a.id}/statement.csv?from=${s.from}&to=${s.to}`);
</script>

<section class="ad-card edge">
  <div class="spread">
    <div>
      <p class="ad-kicker">{a.name} · {a.currency}</p>
      <span class="big"><Amount amount={a.balance.available} currency={a.currency} /></span>
    </div>
    <Status value={a.status} />
  </div>
  <dl class="facts">
    <dt>{t('account.number')}</dt><dd class="mono">{accountNumber(a.number)}</dd>
    <dt>{t('account.ledger')}</dt><dd><Amount amount={a.balance.ledger} currency={a.currency} /></dd>
    <dt>{t('account.held')}</dt><dd><Amount amount={a.balance.held} currency={a.currency} /></dd>
  </dl>
</section>

<section class="ad-card edge">
  <h2>{t('account.statement')}</h2>
  <form method="GET" class="row">
    <label class="ad-field"><span>{t('statement.from')}</span><input class="ad-input" type="date" name="from" value={s.from} /></label>
    <label class="ad-field"><span>{t('statement.to')}</span><input class="ad-input" type="date" name="to" value={s.to} /></label>
    <div style="align-self: end" class="row">
      <button class="ad-btn ad-btn--outline">{t('statement.show')}</button>
      <a class="ad-btn ad-btn--outline" href={csv} download data-sveltekit-reload>{t('account.csv')}</a>
    </div>
  </form>
  <div class="grid stats">
    <div class="ad-band"><p class="ad-kicker">{t('statement.opening')}</p><Amount amount={s.openingBalance} currency={a.currency} /></div>
    <div class="ad-band"><p class="ad-kicker">{t('statement.in')}</p><Amount amount={s.totalIn} currency={a.currency} /></div>
    <div class="ad-band"><p class="ad-kicker">{t('statement.out')}</p><Amount amount={s.totalOut} currency={a.currency} /></div>
    <div class="ad-band"><p class="ad-kicker">{t('statement.closing')}</p><Amount amount={s.closingBalance} currency={a.currency} /></div>
  </div>
  {#if s.truncated}<p class="ad-alert ad-alert--warn">{t('statement.truncated')}</p>{/if}
  {#if s.lines.length === 0}
    <p class="muted">{t('activity.empty')}</p>
  {:else}
    <div class="mk-table-wrap">
      <table class="mk-table">
        <thead>
          <tr><th>{t('col.date')}</th><th>{t('col.description')}</th><th class="num">{t('col.amount')}</th><th class="num">{t('col.balance')}</th></tr>
        </thead>
        <tbody>
          {#each s.lines as line}
            <tr>
              <td class="muted">{date(line.postedAtUtc, data.lang)}</td>
              <td>{line.description}<br /><small class="mono muted">{line.transactionReference}</small></td>
              <td class="num"><Amount amount={line.amount} currency={line.currency} signed /></td>
              <td class="num"><Amount amount={line.balanceAfter} currency={line.currency} /></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

<style>
  .stats {
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
  }
</style>
