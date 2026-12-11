<script lang="ts">
  import FormMessage from '$lib/components/FormMessage.svelte';
  import Status from '$lib/components/Status.svelte';
  import { accountNumber } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';
  import { CURRENCIES } from '$lib/types';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const v = $derived((form?.values ?? {}) as Record<string, string | undefined>);
  let type = $state('internal');
</script>

<FormMessage {form} done={t('common.done')} />

<section class="ad-card edge">
  <h2>{t('beneficiaries.title')}</h2>
  {#if data.beneficiaries.length === 0}
    <p class="muted">{t('beneficiaries.empty')}</p>
  {:else}
    <div class="mk-table-wrap">
      <table class="mk-table">
        <thead><tr><th>{t('col.name')}</th><th>{t('col.type')}</th><th>{t('col.account')}</th><th>{t('beneficiaries.screening')}</th><th></th></tr></thead>
        <tbody>
          {#each data.beneficiaries as b}
            <tr>
              <td>{b.name}{#if b.bankName}<br /><small class="muted">{b.bankName} · {b.countryCode}</small>{/if}</td>
              <td>{statusLabel(b.type, data.lang)} · {b.currency}</td>
              <td class="mono">{b.iban ?? accountNumber(b.accountNumber)}{#if b.bic}<br /><small class="muted">{b.bic}</small>{/if}</td>
              <td><Status value={b.screeningStatus} /></td>
              <td class="num">
                <form method="POST" action="?/remove"><input type="hidden" name="id" value={b.id} /><button class="ad-btn ad-btn--outline ad-btn--sm">{t('beneficiaries.remove')}</button></form>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

<section class="ad-card edge" style="max-width: 46rem">
  <h2>{t('beneficiaries.add')}</h2>
  <form method="POST" action="?/add" class="stack">
    <div class="ad-tabs" role="radiogroup">
      <label class="ad-check"><input type="radio" name="type" value="internal" bind:group={type} /> {statusLabel('internal', data.lang)}</label>
      <label class="ad-check"><input type="radio" name="type" value="external" bind:group={type} /> {statusLabel('external', data.lang)}</label>
    </div>
    <label class="ad-field"><span>{t('col.name')}</span><input class="ad-input" name="name" required maxlength="140" value={v.name ?? ''} /></label>
    {#if type === 'internal'}
      <label class="ad-field"><span>{t('account.number')}</span><input class="ad-input mono" name="accountNumber" required placeholder="ADC…" value={v.accountNumber ?? ''} /></label>
    {:else}
      <div class="form-grid">
        <label class="ad-field"><span>{t('beneficiaries.iban')}</span><input class="ad-input mono" name="iban" required value={v.iban ?? ''} /></label>
        <label class="ad-field"><span>{t('beneficiaries.bic')}</span><input class="ad-input mono" name="bic" value={v.bic ?? ''} /></label>
        <label class="ad-field"><span>{t('beneficiaries.bank')}</span><input class="ad-input" name="bankName" value={v.bankName ?? ''} /></label>
        <label class="ad-field"><span>{t('register.country')}</span><input class="ad-input" name="countryCode" maxlength="2" value={v.countryCode ?? ''} /></label>
        <label class="ad-field">
          <span>{t('account.currency')}</span>
          <select class="ad-input" name="currency">{#each CURRENCIES as c}<option selected={v.currency === c}>{c}</option>{/each}</select>
        </label>
      </div>
    {/if}
    <div><button class="ad-btn">{t('beneficiaries.add')}</button></div>
  </form>
</section>
