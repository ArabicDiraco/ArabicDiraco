<script lang="ts">
  import { enhance } from '$app/forms';
  import Seo from '$lib/components/Seo.svelte';
  import { count, href, lang, t } from '$lib/i18n/stores';
  import { formatAed, formatPrice, placeName } from '$lib/types';

  export let data;
  export let form;

  // Bound, so moving a slider never resets what was typed.
  let contact = { name: '', email: '', phone: '', notes: '', ...(form && 'values' in form ? form.values : {}) };

  let propertyPrice = data.initialPrice || 3500000;
  let downPaymentPct = 20;
  let interestRate = 4.25;
  let years = 25;
  let residency = 'UAE Resident';

  function applyResidency(type: string) {
    residency = type;
    if (type === 'UAE National') downPaymentPct = 15;
    else if (type === 'UAE Resident') downPaymentPct = 20;
    else downPaymentPct = 35;
  }

  $: fmt = (amount: number): string => formatAed(amount, $lang);

  $: downPayment = (propertyPrice * downPaymentPct) / 100;
  $: loanAmount = Math.max(0, propertyPrice - downPayment);
  $: monthlyRate = interestRate / 100 / 12;
  $: months = years * 12;
  $: monthlyPayment =
    loanAmount <= 0
      ? 0
      : monthlyRate === 0
        ? loanAmount / months
        : (loanAmount * (monthlyRate * Math.pow(1 + monthlyRate, months))) / (Math.pow(1 + monthlyRate, months) - 1);
  $: totalRepayment = monthlyPayment * months;
  $: totalInterest = Math.max(0, totalRepayment - loanAmount);
  $: principalSharePct = totalRepayment > 0 ? Math.round((loanAmount / totalRepayment) * 100) : 100;
  $: dldFees = propertyPrice * 0.04 + 4200;
  $: minMonthlyIncome = monthlyPayment * 2.5;

  $: matchingHomes = data.forSale.filter((p) => p.price <= propertyPrice * 1.05).slice(0, 3);
</script>

<Seo
  title={$t('Dubai Mortgage Calculator (AED) | HomeNet (homenet.ae)')}
  description={$t('Calculate your monthly mortgage payment in AED, the down payment, and the fees of the Dubai Land Department.')}
/>

<section class="mg-hero">
  <div class="hn-container mg-hero-inner">
    <p class="ad-kicker">{$t('HomeNet Dubai · AED Mortgage Calculator')}</p>
    <h1>{$t('Calculate your Dubai mortgage')}</h1>
    <p class="mg-sub">
      {$t('Estimate your monthly payment, the down payment, and the transfer fees of the Dubai Land Department (DLD).')}
    </p>
  </div>
</section>

<div class="hn-container mg-body">
  <div class="mg-grid">
    <!-- Left: Interactive AED Calculator Controls -->
    <section class="ad-card mg-calc-card">
      <div class="mg-card-head">
        <h2>{$t('Dubai loan details')}</h2>
        <span class="mg-aed-pill">{$t('AED only · Dubai')}</span>
      </div>

      <div class="mg-residency">
        <span class="mg-label">{$t('Buyer profile (UAE Central Bank LTV)')}</span>
        <div class="mg-res-pills">
          {#each ['UAE National', 'UAE Resident', 'Non-Resident'] as r}
            <button
              type="button"
              class="ad-chip"
              class:active={residency === r}
              on:click={() => applyResidency(r)}
            >
              {$t(r)}
            </button>
          {/each}
        </div>
      </div>

      <!-- Property Price -->
      <div class="mg-control">
        <div class="mg-control-top">
          <label for="mg-price">{$t('Dubai property price')}</label>
          <strong class="mg-val">{fmt(propertyPrice)}</strong>
        </div>
        <input
          id="mg-price"
          type="range"
          min="500000"
          max="35000000"
          step="50000"
          bind:value={propertyPrice}
        />
        <input
          type="number"
          class="ad-input"
          min="500000"
          step="50000"
          bind:value={propertyPrice}
          aria-label={$t('Property price in AED')}
        />
      </div>

      <!-- Down Payment -->
      <div class="mg-control">
        <div class="mg-control-top">
          <label for="mg-dp">{$t('Down payment ({pct}%)', { pct: downPaymentPct })}</label>
          <strong class="mg-val">{fmt(downPayment)}</strong>
        </div>
        <input id="mg-dp" type="range" min="15" max="80" step="1" bind:value={downPaymentPct} />
        <div class="mg-ticks">
          <span>15%</span>
          <span>20%</span>
          <span>35%</span>
          <span>50%</span>
          <span>80%</span>
        </div>
      </div>

      <!-- Interest Rate & Loan Term -->
      <div class="mg-two-col">
        <div class="mg-control">
          <div class="mg-control-top">
            <label for="mg-rate">{$t('Interest rate')}</label>
            <strong class="mg-val">{interestRate.toFixed(2)}%</strong>
          </div>
          <input id="mg-rate" type="range" min="2.0" max="9.5" step="0.05" bind:value={interestRate} />
          <input
            type="number"
            class="ad-input"
            min="0"
            max="15"
            step="0.05"
            bind:value={interestRate}
            aria-label={$t('Annual interest rate percent')}
          />
        </div>

        <div class="mg-control">
          <div class="mg-control-top">
            <label for="mg-years">{$t('Loan term')}</label>
            <strong class="mg-val">{$count('year', years)}</strong>
          </div>
          <input id="mg-years" type="range" min="5" max="25" step="1" bind:value={years} />
          <div class="mg-ticks">
            <span>{$count('year', 5)}</span>
            <span>{$count('year', 10)}</span>
            <span>{$count('year', 20)}</span>
            <span>{$count('year', 25)}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Right: Live AED Payment Summary + Pre-Approval Form -->
    <aside class="mg-side">
      <div class="ad-card mg-result-card">
        <p class="ad-kicker">{$t('Estimated monthly payment')}</p>
        <div class="mg-monthly">{fmt(monthlyPayment)}<span>{$t('/ mo')}</span></div>

        <div class="mg-bar" aria-hidden="true">
          <div class="mg-bar-principal" style="width: {principalSharePct}%"></div>
        </div>
        <div class="mg-bar-legend">
          <span><i class="dot dot-p"></i> {$t('Principal ({pct}%)', { pct: principalSharePct })}</span>
          <span><i class="dot dot-i"></i> {$t('Interest ({pct}%)', { pct: 100 - principalSharePct })}</span>
        </div>

        <dl class="mg-breakdown">
          <div>
            <dt>{$t('Loan amount')}</dt>
            <dd>{fmt(loanAmount)}</dd>
          </div>
          <div>
            <dt>{$t('Down payment ({pct}%)', { pct: downPaymentPct })}</dt>
            <dd>{fmt(downPayment)}</dd>
          </div>
          <div>
            <dt>{$t('Total interest ({years})', { years: $count('year', years) })}</dt>
            <dd>{fmt(totalInterest)}</dd>
          </div>
          <div>
            <dt>{$t('Est. DLD & trustee fees (4% + AED 4.2k)')}</dt>
            <dd>{fmt(dldFees)}</dd>
          </div>
          <div>
            <dt>{$t('Recommended monthly income')}</dt>
            <dd>{fmt(minMonthlyIncome)}+</dd>
          </div>
        </dl>
      </div>

      <div class="ad-card mg-apply-card">
        <p class="ad-kicker">{$t('HomeNet desk')}</p>
        <h3>{$t('A question about your mortgage?')}</h3>
        <p class="mg-apply-sub">{$t('Leave your details and we contact you by email or phone. The calculation above is sent along. Only a bank can approve a mortgage.')}</p>

        {#if form?.sent}
          <div class="ad-alert ad-alert--success">
            {$t('Your request is sent. You get an answer by email or phone.')}
          </div>
        {:else}
          {#if form?.error}
            <div class="ad-alert ad-alert--error">{form.error}</div>
          {/if}
          <form method="POST" action="?/apply" class="mg-form" use:enhance={() => ({ update }) => update({ reset: false })}>
            <input type="hidden" name="propertyPrice" value={Math.round(propertyPrice)} />
            <input type="hidden" name="downPaymentPct" value={downPaymentPct} />
            <input type="hidden" name="years" value={years} />
            <input type="hidden" name="residency" value={residency} />

            <label>
              <span>{$t('Full name')}</span>
              <input class="ad-input" name="name" required maxlength="80" autocomplete="name" bind:value={contact.name} placeholder={$t('Your full name')} />
            </label>
            <label>
              <span>{$t('Email address')}</span>
              <input class="ad-input" type="email" dir="ltr" name="email" required maxlength="160" autocomplete="email" bind:value={contact.email} placeholder="you@example.com" />
            </label>
            <label>
              <span>{$t('UAE / Mobile phone')}</span>
              <input class="ad-input" type="tel" name="phone" dir="ltr" maxlength="40" autocomplete="tel" bind:value={contact.phone} placeholder="+971 50 000 0000" />
            </label>
            <label>
              <span>{$t('Notes (optional)')}</span>
              <textarea class="ad-textarea" name="notes" rows="2" maxlength="1500" placeholder={$t('Preferred Dubai district, fixed vs. variable rate…')} bind:value={contact.notes}></textarea>
            </label>
            <button type="submit" class="mg-cta-btn">{$t('Send request')}</button>
          </form>
        {/if}
      </div>
    </aside>
  </div>

  <!-- Dubai Homes Matching Calculated AED Budget -->
  {#if matchingHomes.length > 0}
    <section class="mg-matches">
      <div class="mg-sec-head">
        <div>
          <h2>{$t('Dubai properties within your budget')}</h2>
          <span class="mg-meta">{$t('Active Dubai listings for sale up to {price}', { price: fmt(propertyPrice) })}</span>
        </div>
        <a href={$href('/?purpose=buy')} class="mg-link">{$t('Browse all Dubai homes ›')}</a>
      </div>

      <div class="mg-matches-grid">
        {#each matchingHomes as p (p.id)}
          <a href={$href(`/properties/${p.slug}`)} class="ad-card mg-match-card">
            <img src={p.images[0] || '/homenet/art/villa-palm.svg'} alt={p.title} loading="lazy" />
            <div class="mg-match-body">
              <strong>{p.title}</strong>
              <span>{placeName(p, $lang)}</span>
              <span class="mg-match-price">{formatPrice(p, $lang)}</span>
            </div>
          </a>
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .mg-hero {
    background: linear-gradient(180deg, #eef7fc 0%, #ffffff 100%);
    border-bottom: 1px solid var(--ad-line);
    padding: 2.25rem 0 2rem;
  }

  .mg-hero-inner h1 {
    margin-top: 0.4rem;
    font-size: clamp(1.85rem, 3.6vw, 2.6rem);
  }

  .mg-sub {
    margin: 0.6rem 0 0;
    max-width: 62ch;
    color: var(--ad-muted);
    line-height: 1.55;
  }

  .mg-body {
    padding-top: 2rem;
    padding-bottom: 3.5rem;
  }

  .mg-grid {
    display: grid;
    grid-template-columns: 1.35fr 1fr;
    gap: 1.75rem;
    align-items: start;
  }

  .mg-calc-card {
    padding: 1.65rem;
    display: flex;
    flex-direction: column;
    gap: 1.45rem;
  }

  .mg-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .mg-card-head h2 {
    font-size: 1.3rem;
  }

  .mg-aed-pill {
    padding: 0.3rem 0.75rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .mg-res-pills {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
  }

  .mg-residency {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .mg-label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  .mg-control {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .mg-control-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
  }

  .mg-control-top label {
    font-size: 0.9rem;
    font-weight: 500;
    color: var(--ad-text);
  }

  .mg-val {
    font-family: var(--font-display);
    font-size: 1.15rem;
    color: var(--hn-action);
    font-variant-numeric: tabular-nums;
  }

  .mg-control input[type='range'] {
    width: 100%;
    accent-color: var(--hn-action);
    cursor: pointer;
  }

  .mg-ticks {
    display: flex;
    justify-content: space-between;
    font-size: 0.75rem;
    color: var(--ad-muted);
    font-variant-numeric: tabular-nums;
  }

  .mg-two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.25rem;
  }

  .mg-side {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .mg-result-card,
  .mg-apply-card {
    padding: 1.5rem;
  }

  .mg-monthly {
    margin-top: 0.35rem;
    font-family: var(--font-display);
    font-size: clamp(2rem, 3.2vw, 2.55rem);
    font-weight: 600;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .mg-monthly span {
    font-size: 1rem;
    font-weight: 500;
    color: var(--ad-muted);
    margin-inline-start: 0.25rem;
  }

  .mg-bar {
    margin-top: 1rem;
    height: 10px;
    border-radius: 999px;
    background: var(--hn-panel);
    overflow: hidden;
  }

  .mg-bar-principal {
    height: 100%;
    background: var(--hn-action);
  }

  .mg-bar-legend {
    margin-top: 0.5rem;
    display: flex;
    justify-content: space-between;
    font-size: 0.78rem;
    color: var(--ad-muted);
  }

  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 999px;
    margin-inline-end: 0.3rem;
  }

  .dot-p {
    background: var(--hn-action);
  }

  .dot-i {
    background: var(--hn-panel);
  }

  .mg-breakdown {
    margin: 1.25rem 0 0;
  }

  .mg-breakdown > div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.6rem 0;
    border-bottom: 1px dashed var(--ad-line);
    font-size: 0.88rem;
  }

  .mg-breakdown > div:last-child {
    border-bottom: none;
  }

  .mg-breakdown dt {
    color: var(--ad-muted);
  }

  .mg-breakdown dd {
    margin: 0;
    font-weight: 600;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .mg-apply-card h3 {
    margin-top: 0.25rem;
    font-size: 1.15rem;
  }

  .mg-apply-sub {
    margin: 0.35rem 0 1rem;
    font-size: 0.85rem;
    color: var(--ad-muted);
  }

  .mg-form {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .mg-form label {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--ad-muted);
  }

  .mg-cta-btn {
    margin-top: 0.25rem;
    width: 100%;
    padding: 0.75rem 1rem;
    border: none;
    border-radius: 10px;
    background: var(--hn-panel);
    color: var(--hn-panel-ink);
    font-size: 0.94rem;
    font-weight: 700;
    cursor: pointer;
  }

  .mg-cta-btn:hover {
    background: color-mix(in srgb, var(--hn-panel) 90%, black);
  }

  .mg-matches {
    margin-top: 3rem;
  }

  .mg-sec-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
    margin-bottom: 1.15rem;
  }

  .mg-sec-head h2 {
    font-size: 1.4rem;
  }

  .mg-meta {
    font-size: 0.85rem;
    color: var(--ad-muted);
  }

  .mg-link {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--hn-action);
  }

  .mg-link:hover {
    text-decoration: underline;
  }

  .mg-matches-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.25rem;
  }

  .mg-match-card {
    overflow: hidden;
  }

  .mg-match-card img {
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
  }

  .mg-match-body {
    padding: 0.95rem 1.05rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .mg-match-body strong {
    color: var(--hn-action);
    font-size: 0.96rem;
  }

  .mg-match-body span {
    font-size: 0.82rem;
    color: var(--ad-muted);
  }

  .mg-match-price {
    font-family: var(--font-display);
    font-size: 1rem !important;
    font-weight: 600;
    color: var(--ad-ink) !important;
  }

  @media (max-width: 900px) {
    .mg-grid,
    .mg-matches-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .mg-two-col {
      grid-template-columns: 1fr;
    }
  }
</style>
