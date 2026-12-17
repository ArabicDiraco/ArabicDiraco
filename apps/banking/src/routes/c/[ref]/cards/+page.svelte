<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import FormMessage from '$lib/components/FormMessage.svelte';
  import Status from '$lib/components/Status.svelte';
  import { accountNumber } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';
  import type { CardAuthorization } from '$lib/types';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const key = $derived((form?.key as string | undefined) ?? data.key);
  const auth = $derived(form?.authorization as CardAuthorization | undefined);
</script>

<p class="ad-alert">{t('cards.pci')}</p>
<FormMessage {form} done={t('common.done')} />
{#if auth}
  <p class="ad-alert" class:ad-alert--ok={auth.status === 'approved'} class:ad-alert--error={auth.status !== 'approved'} role="status">
    {statusLabel(auth.status, data.lang)} · <Amount amount={auth.amount} currency={auth.currency} />{#if auth.declineReason} · {auth.declineReason}{/if}
  </p>
{/if}

{#if data.cards.length === 0}
  <p class="ad-band">{t('cards.empty')}</p>
{/if}

<div class="grid cards">
  {#each data.cards as c}
    <article class="ad-card" data-testid="card">
      <div class="plastic" class:frozen={c.status === 'frozen'}>
        <div class="spread"><span>{c.brand}</span><span>{statusLabel(c.form, data.lang)}</span></div>
        <span class="pan num">•••• •••• •••• {c.last4}</span>
        <div class="spread"><span>{c.holderName}</span><span class="num">{c.expiry}</span></div>
      </div>
      <div class="spread"><Status value={c.status} /><span class="mono muted">{accountNumber(c.accountNumber)}</span></div>
      <form method="POST" action="?/change" class="row">
        <input type="hidden" name="id" value={c.id} />
        {#if c.status === 'inactive' || c.status === 'requested'}<button class="ad-btn ad-btn--sm" name="change" value="activate">{t('cards.activate')}</button>{/if}
        {#if c.status === 'active'}<button class="ad-btn ad-btn--outline ad-btn--sm" name="change" value="freeze">{t('cards.freeze')}</button>{/if}
        {#if c.status === 'frozen'}<button class="ad-btn ad-btn--sm" name="change" value="unfreeze">{t('cards.unfreeze')}</button>{/if}
        {#if c.status !== 'cancelled'}<button class="ad-btn ad-btn--danger ad-btn--sm" name="change" value="cancel">{t('cards.cancel')}</button>{/if}
      </form>
      {#if c.status !== 'cancelled'}
        <details>
          <summary>{t('cards.limits')}</summary>
          <form method="POST" action="?/limits" class="stack">
            <input type="hidden" name="id" value={c.id} />
            <div class="form-grid">
              <label class="ad-field"><span>{t('cards.daily')} ({c.currency})</span><input class="ad-input num" name="dailyLimit" inputmode="decimal" value={c.dailyLimit ?? ''} /></label>
              <label class="ad-field"><span>{t('cards.monthly')} ({c.currency})</span><input class="ad-input num" name="monthlyLimit" inputmode="decimal" value={c.monthlyLimit ?? ''} /></label>
            </div>
            <label class="ad-check"><input type="checkbox" name="onlinePayments" checked={c.onlinePayments} /> {t('cards.online')}</label>
            <label class="ad-check"><input type="checkbox" name="contactless" checked={c.contactless} /> {t('cards.contactless')}</label>
            <div><button class="ad-btn ad-btn--sm">{t('cards.save')}</button></div>
          </form>
        </details>
        {#if c.status === 'active'}
          <details>
            <summary>{t('cards.simulate')}</summary>
            <form method="POST" action="?/simulate" class="stack">
              <input type="hidden" name="id" value={c.id} />
              <input type="hidden" name="key" value={key} />
              <div class="form-grid">
                <label class="ad-field"><span>{t('pay.amount')} ({c.currency})</span><input class="ad-input num" name="amount" inputmode="decimal" required /></label>
                <label class="ad-field"><span>{t('cards.merchant')}</span><input class="ad-input" name="merchant" value="Sandbox Store" /></label>
              </div>
              <div><button class="ad-btn ad-btn--outline ad-btn--sm">{t('cards.simulate')}</button></div>
            </form>
          </details>
        {/if}
      {/if}
    </article>
  {/each}
</div>

<section class="ad-card edge" style="max-width: 46rem">
  <h2>{t('cards.request')}</h2>
  <form method="POST" action="?/request" class="form-grid">
    <label class="ad-field">
      <span>{t('col.account')}</span>
      <select class="ad-input" name="accountId">{#each data.accounts as a}<option value={a.id}>{a.currency} · {a.name}</option>{/each}</select>
    </label>
    <label class="ad-field">
      <span>{t('cards.form')}</span>
      <select class="ad-input" name="form"><option value="virtual">{t('cards.virtual')}</option><option value="physical">{t('cards.physical')}</option></select>
    </label>
    <div style="align-self: end"><button class="ad-btn">{t('cards.request')}</button></div>
  </form>
</section>

<style>
  .cards {
    grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr));
  }
  .plastic {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 1rem;
    aspect-ratio: 1.586;
    padding: 1.125rem;
    border-radius: 14px;
    background: var(--ad-plastic);
    color: var(--ad-on-plastic);
    font-family: var(--ad-heading-font);
    font-size: 0.875rem;
    direction: ltr;
  }
  .plastic.frozen {
    opacity: 0.55;
  }
  .pan {
    font-size: 1.125rem;
    letter-spacing: 0.08em;
  }
  summary {
    cursor: pointer;
    font-weight: 600;
    margin-bottom: 0.5rem;
  }
</style>
