<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import FormMessage from '$lib/components/FormMessage.svelte';
  import { accountNumber, date } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';
  import type { Quote } from '$lib/types';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const type = $derived((form?.type as string | undefined) ?? data.type);
  const key = $derived((form?.key as string | undefined) ?? data.key);
  const v = $derived((form?.values ?? {}) as Record<string, string | undefined>);
  const quote = $derived(form?.quote as Quote | undefined);
  const internalBen = $derived(data.beneficiaries.filter((b) => b.type === 'internal'));
  const externalBen = $derived(data.beneficiaries.filter((b) => b.type === 'external'));
  const base = $derived(`/c/${data.customer.reference}/pay`);
  let busy = $state(false);
  // Disable the button only after the browser has read the form: changing state inside the submit event re-renders
  // the inputs before their values are collected. The idempotency key already makes a second submit harmless.
  const lock = () => setTimeout(() => (busy = true));
</script>

<section class="ad-card edge" style="max-width: 46rem">
  <h2>{t('pay.title')}</h2>
  <nav class="ad-tabs">
    <a href={`${base}?type=internal`} aria-current={type === 'internal' ? 'page' : undefined}>{t('pay.internal')}</a>
    <a href={`${base}?type=external`} aria-current={type === 'external' ? 'page' : undefined}>{t('pay.external')}</a>
    <a href={`${base}?type=fx`} aria-current={type === 'fx' ? 'page' : undefined}>{t('pay.fx')}</a>
  </nav>

  <FormMessage {form} />

  {#snippet fromAccount(only?: string)}
    <label class="ad-field">
      <span>{t('pay.from')}</span>
      <select class="ad-input" name="fromAccountId" required>
        {#each data.accounts.filter((a) => !only || a.currency === only) as a}
          <option value={a.id} selected={v.fromAccountId === a.id}>{a.currency} · {a.name} · {a.balance.available}</option>
        {/each}
      </select>
    </label>
  {/snippet}

  {#if type === 'internal'}
    <form method="POST" action="?/internal" class="stack" onsubmit={lock}>
      <input type="hidden" name="key" value={key} />
      {@render fromAccount()}
      {#if internalBen.length}
        <label class="ad-field">
          <span>{t('pay.beneficiary')}</span>
          <select class="ad-input" name="beneficiaryId">
            <option value="">—</option>
            {#each internalBen as b}<option value={b.id} selected={v.beneficiaryId === b.id}>{b.name} · {b.accountNumber}</option>{/each}
          </select>
        </label>
      {/if}
      <label class="ad-field">
        <span>{t('pay.toNumber')}</span>
        <input class="ad-input mono" name="toAccountNumber" placeholder="ADC…" value={v.toAccountNumber ?? ''} autocomplete="off" />
      </label>
      <div class="form-grid">
        <label class="ad-field"><span>{t('pay.amount')}</span><input class="ad-input num" name="amount" inputmode="decimal" pattern={'\\d+(\\.\\d{1,2})?'} required value={v.amount ?? ''} /></label>
        <label class="ad-field"><span>{t('pay.description')}</span><input class="ad-input" name="description" maxlength="140" value={v.description ?? ''} /></label>
      </div>
      <div><button class="ad-btn" disabled={busy}>{t('pay.send')}</button></div>
    </form>
  {:else if type === 'external'}
    <p class="ad-alert">{t('pay.externalNote')}</p>
    {#if externalBen.length === 0}
      <p class="muted">{t('pay.noBeneficiaries')} <a href={`/c/${data.customer.reference}/beneficiaries`}>{t('beneficiaries.add')}</a></p>
    {:else}
      <form method="POST" action="?/external" class="stack" onsubmit={lock}>
        <input type="hidden" name="key" value={key} />
        {@render fromAccount()}
        <label class="ad-field">
          <span>{t('pay.beneficiary')}</span>
          <select class="ad-input" name="beneficiaryId" required>
            {#each externalBen as b}<option value={b.id} selected={v.beneficiaryId === b.id}>{b.name} · {b.currency} · {b.iban}</option>{/each}
          </select>
        </label>
        <div class="form-grid">
          <label class="ad-field"><span>{t('pay.amount')}</span><input class="ad-input num" name="amount" inputmode="decimal" pattern={'\\d+(\\.\\d{1,2})?'} required value={v.amount ?? ''} /></label>
          <label class="ad-field"><span>{t('pay.description')}</span><input class="ad-input" name="description" maxlength="140" value={v.description ?? ''} /></label>
        </div>
        <div><button class="ad-btn" disabled={busy}>{t('pay.send')}</button></div>
      </form>
    {/if}
  {:else}
    {#if !quote}
      <form method="POST" action="?/quote" class="stack">
        <input type="hidden" name="key" value={key} />
        {@render fromAccount()}
        <label class="ad-field">
          <span>{t('pay.toAccount')}</span>
          <select class="ad-input" name="toAccountNumber" required>
            {#each data.accounts as a}<option value={a.number} selected={v.toAccountNumber === a.number}>{a.currency} · {a.name} · {accountNumber(a.number)}</option>{/each}
          </select>
        </label>
        <label class="ad-field"><span>{t('pay.amount')}</span><input class="ad-input num" name="amount" inputmode="decimal" pattern={'\\d+(\\.\\d{1,2})?'} required value={v.amount ?? ''} /></label>
        <div><button class="ad-btn">{t('pay.quote')}</button></div>
      </form>
    {:else}
      <div class="ad-band stack" data-testid="fx-quote">
        <dl class="facts">
          <dt>{t('pay.amount')}</dt><dd><Amount amount={quote.sellAmount} currency={quote.sellCurrency} /></dd>
          <dt>{t('pay.youGet')}</dt><dd><strong><Amount amount={quote.buyAmount} currency={quote.buyCurrency} /></strong></dd>
          <dt>{t('pay.rate')}</dt><dd class="num">1 {quote.sellCurrency} = {quote.customerRate} {quote.buyCurrency}</dd>
          <dt>{t('pay.mid')}</dt><dd class="num">{quote.midRate} · {quote.spreadBasisPoints} bp</dd>
          <dt>{t('pay.fee')}</dt><dd><Amount amount={quote.fee} currency={quote.sellCurrency} /></dd>
          <dt>{t('pay.quoteValid')}</dt><dd>{date(quote.expiresAtUtc, data.lang)}</dd>
        </dl>
        <p class="muted">{statusLabel(quote.provider, data.lang)}</p>
      </div>
      <form method="POST" action="?/fx" class="row" onsubmit={lock}>
        <input type="hidden" name="key" value={key} />
        <input type="hidden" name="fromAccountId" value={v.fromAccountId} />
        <input type="hidden" name="toAccountNumber" value={v.toAccountNumber} />
        <input type="hidden" name="amount" value={v.amount} />
        <input type="hidden" name="quoteId" value={quote.id} />
        <button class="ad-btn" disabled={busy}>{t('pay.exchange')}</button>
        <a class="ad-btn ad-btn--outline" href={`${base}?type=fx`}>{t('common.back')}</a>
      </form>
    {/if}
  {/if}
</section>
