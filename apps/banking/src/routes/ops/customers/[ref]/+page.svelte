<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import FormMessage from '$lib/components/FormMessage.svelte';
  import Status from '$lib/components/Status.svelte';
  import { accountNumber, date } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const d = $derived(data.detail);
  const c = $derived(d.customer);
</script>

<a class="muted" href="/ops/customers">← {t('nav.customers')}</a>
<FormMessage {form} done={t('common.done')} />

<div class="spread">
  <div>
    <p class="ad-kicker">{statusLabel(c.type, data.lang)} · <span class="mono">{c.reference}</span>{#if c.isSynthetic} · SYNTHETIC{/if}</p>
    <h2 class="ad-title">{c.displayName}</h2>
  </div>
  <div class="row"><Status value={c.status} /><Status value={c.verificationStatus} /><Status value={c.riskRating} /></div>
</div>

<div class="grid">
  <section class="ad-card">
    <dl class="facts">
      <dt>{t('register.legalName')}</dt><dd>{c.legalName}</dd>
      <dt>Email</dt><dd>{c.email}</dd>
      <dt>{t('register.country')}</dt><dd>{c.countryCode}</dd>
      {#if c.dateOfBirth}<dt>{t('register.dob')}</dt><dd>{c.dateOfBirth}</dd>{/if}
      {#if c.registrationNumber}<dt>{t('register.regNo')}</dt><dd>{c.registrationNumber}</dd>{/if}
      <dt>{t('ops.riskScore')}</dt><dd class="num">{d.risk.score} ({statusLabel(d.risk.rating, data.lang)})</dd>
      <dt>{t('ops.factors')}</dt><dd>{d.risk.reasons?.join(' · ') || '—'}</dd>
    </dl>
  </section>
  <section class="ad-card">
    <form method="POST" action="?/status" class="stack">
      <div class="form-grid">
        <label class="ad-field">
          <span>{t('ops.customerStatus')}</span>
          <select class="ad-input" name="status">
            <option value="">—</option>
            {#each ['active', 'restricted', 'closed'] as s}<option value={s}>{statusLabel(s, data.lang)}</option>{/each}
          </select>
        </label>
        <label class="ad-field">
          <span>{t('ops.riskRating')}</span>
          <select class="ad-input" name="riskRating">
            <option value="">—</option>
            {#each ['low', 'medium', 'high'] as s}<option value={s}>{statusLabel(s, data.lang)}</option>{/each}
          </select>
        </label>
      </div>
      <label class="ad-field"><span>{t('common.reason')}</span><input class="ad-input" name="reason" required minlength="5" maxlength="500" /></label>
      <div class="row">
        <button class="ad-btn">{t('common.save')}</button>
        <button class="ad-btn ad-btn--outline" formaction="?/rescreen" formnovalidate>{t('ops.rescreen')}</button>
      </div>
    </form>
  </section>
</div>

<section class="ad-card edge">
  <h3>{t('overview.accounts')}</h3>
  <div class="mk-table-wrap">
    <table class="mk-table">
      <thead><tr><th>{t('col.account')}</th><th>{t('col.status')}</th><th class="num">{t('account.ledger')}</th><th class="num">{t('account.held')}</th><th></th></tr></thead>
      <tbody>
        {#each d.accounts as a}
          <tr>
            <td>{a.name}<br /><small class="mono muted">{accountNumber(a.number)}</small></td>
            <td><Status value={a.status} /></td>
            <td class="num"><Amount amount={a.balance.ledger} currency={a.currency} /></td>
            <td class="num"><Amount amount={a.balance.held} currency={a.currency} /></td>
            <td class="num">
              {#if a.status !== 'closed'}
                <form method="POST" action="?/account" class="row">
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="status" value={a.status === 'frozen' ? 'active' : 'frozen'} />
                  <input class="ad-input" name="reason" required minlength="5" placeholder={t('common.reason')} style="max-width: 12rem" />
                  <button class="ad-btn ad-btn--outline ad-btn--sm">{a.status === 'frozen' ? t('ops.unfreeze') : t('ops.freeze')}</button>
                </form>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<div class="grid">
  <section class="ad-card">
    <h3>{t('ops.members')}</h3>
    <ul class="plain">
      {#each d.members as m}<li>{m.name} · <span class="muted">{m.email}</span> · {statusLabel(m.role, data.lang)}</li>{/each}
    </ul>
  </section>
  <section class="ad-card">
    <h3>{t('nav.cases')}</h3>
    <ul class="plain">
      {#each d.cases as k}
        <li><a href={`/ops/cases/${k.id}`} class="mono">{k.reference}</a> · {statusLabel(k.type, data.lang)} · <Status value={k.status} /> <small class="muted">{date(k.createdAtUtc, data.lang)}</small></li>
      {:else}<li class="muted">{t('common.none')}</li>{/each}
    </ul>
  </section>
</div>

<style>
  .plain {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
</style>
