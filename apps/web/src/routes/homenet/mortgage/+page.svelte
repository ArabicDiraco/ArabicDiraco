<script lang="ts">
  import MessageForm from '$components/common/MessageForm.svelte';
  import SeoHead from '$components/common/SeoHead.svelte';

  function formatPrice(p: { price: number; pricePeriod?: string }): string {
    const num = `AED ${Math.round(p.price).toLocaleString('en-US')}`;
    if (p.pricePeriod === 'month') return `${num} / mo`;
    if (p.pricePeriod === 'year') return `${num} / yr`;
    return num;
  }

  export let data;
  export let form;

  let propertyPrice = data.initialPrice;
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

  function fmt(amount: number): string {
    return `AED ${Math.round(amount).toLocaleString('en-US')}`;
  }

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

<SeoHead
  title="Dubai mortgage calculator in AED | HomeNet"
  description="Work out the monthly payment, the down payment and the fees of the Land Department for a home in Dubai."
/>

<section class="mg-hero">
  <div class="mg-hero-inner">
    <p class="ad-kicker">HomeNet · mortgage calculator</p>
    <h1>What a home in Dubai costs you a month</h1>
    <p class="mg-sub">
      Fill in the price and your own money. You see the monthly payment and the fees of the Land Department. It is an estimate, not an
      offer from a bank.
    </p>
  </div>
</section>

<div class="mg-body">
  <div class="mg-grid">
    <section class="ad-card mg-calc-card">
      <div class="mg-card-head">
        <h2>Your loan</h2>
        <span class="mg-aed-pill">In dirhams (AED)</span>
      </div>

      <div class="mg-residency">
        <span class="mg-label">Who is buying? This sets a usual down payment.</span>
        <div class="mg-res-pills">
          {#each ['UAE National', 'UAE Resident', 'Non-Resident'] as r}
            <button
              type="button"
              class="ad-chip"
              class:active={residency === r}
              aria-pressed={residency === r}
              on:click={() => applyResidency(r)}
            >
              {r}
            </button>
          {/each}
        </div>
      </div>

      <!-- Property Price -->
      <div class="mg-control">
        <div class="mg-control-top">
          <label for="mg-price">Dubai property price</label>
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
          aria-label="Property price in AED"
        />
      </div>

      <!-- Down Payment -->
      <div class="mg-control">
        <div class="mg-control-top">
          <label for="mg-dp">Down payment ({downPaymentPct}%)</label>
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
            <label for="mg-rate">Interest rate</label>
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
            aria-label="Annual interest rate percent"
          />
        </div>

        <div class="mg-control">
          <div class="mg-control-top">
            <label for="mg-years">Loan term</label>
            <strong class="mg-val">{years} years</strong>
          </div>
          <input id="mg-years" type="range" min="5" max="25" step="1" bind:value={years} />
          <div class="mg-ticks">
            <span>5 yrs</span>
            <span>10 yrs</span>
            <span>20 yrs</span>
            <span>25 yrs</span>
          </div>
        </div>
      </div>
    </section>

    <section class="ad-card mg-result-card" aria-label="What it costs">
      <p class="ad-kicker">Estimated monthly payment</p>
      <div class="mg-monthly">{fmt(monthlyPayment)}<span>/ mo</span></div>

      <div class="mg-bar" aria-hidden="true">
        <div class="mg-bar-principal" style="width: {principalSharePct}%"></div>
      </div>
      <div class="mg-bar-legend">
        <span><i class="dot dot-p"></i> Principal ({principalSharePct}%)</span>
        <span><i class="dot dot-i"></i> Interest ({100 - principalSharePct}%)</span>
      </div>

      <dl class="mg-breakdown">
        <div>
          <dt>Loan amount</dt>
          <dd>{fmt(loanAmount)}</dd>
        </div>
        <div>
          <dt>Down payment ({downPaymentPct}%)</dt>
          <dd>{fmt(downPayment)}</dd>
        </div>
        <div>
          <dt>Total interest ({years} yrs)</dt>
          <dd>{fmt(totalInterest)}</dd>
        </div>
        <div>
          <dt>Land Department (4%) and transfer office (AED 4,200)</dt>
          <dd>{fmt(dldFees)}</dd>
        </div>
        <div>
          <dt>Income a month at which this is 40%</dt>
          <dd>{fmt(minMonthlyIncome)}+</dd>
        </div>
      </dl>
    </section>

    <section class="ad-card mg-apply-card">
      <h3>A question about this calculation?</h3>
      <p class="mg-apply-sub">Send it to us, the numbers above go with it. HomeNet is not a bank and does not lend money.</p>
      <MessageForm action="?/ask" topic="homenet-mortgage" {form} messageLabel="Your question" submitLabel="Send my question">
        <input type="hidden" name="propertyPrice" value={Math.round(propertyPrice)} />
        <input type="hidden" name="downPaymentPct" value={downPaymentPct} />
        <input type="hidden" name="years" value={years} />
        <input type="hidden" name="residency" value={residency} />
      </MessageForm>
    </section>
  </div>

  <!-- Dubai Homes Matching Calculated AED Budget -->
  {#if matchingHomes.length > 0}
    <section class="mg-matches">
      <div class="mg-sec-head">
        <div>
          <h2>Dubai properties within your budget</h2>
          <span class="mg-meta">Active Dubai listings for sale up to {fmt(propertyPrice)}</span>
        </div>
        <a href="/homenet?purpose=buy" class="mg-link">Browse all Dubai homes ›</a>
      </div>

      <div class="mg-matches-grid">
        {#each matchingHomes as p (p.id)}
          <a href="/homenet/{p.slug}" class="ad-card mg-match-card">
            <img src={p.images[0] || '/homenet/images/house.jpg'} alt={p.title} loading="lazy" />
            <div class="mg-match-body">
              <strong>{p.title}</strong>
              <span>{p.neighborhood ? `${p.neighborhood}, Dubai` : 'Dubai'}</span>
              <span class="mg-match-price">{formatPrice(p)}</span>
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
    padding: 2.25rem var(--gutter) 2rem;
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
    padding: 2rem var(--gutter) 3.5rem;
  }

  .mg-grid {
    display: grid;
    grid-template-columns: 1.35fr 1fr;
    grid-template-areas:
      'loan result'
      'ask result';
    grid-template-rows: auto 1fr;
    gap: 1.75rem;
    align-items: start;
  }

  .mg-calc-card {
    grid-area: loan;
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
    color: #0071b3;
    font-variant-numeric: tabular-nums;
  }

  .mg-control input[type='range'] {
    width: 100%;
    accent-color: #0071b3;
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

  .mg-result-card,
  .mg-apply-card {
    padding: 1.5rem;
  }

  .mg-result-card {
    grid-area: result;
    position: sticky;
    top: 5rem;
  }

  .mg-apply-card {
    grid-area: ask;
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
    margin-left: 0.25rem;
  }

  .mg-bar {
    margin-top: 1rem;
    height: 10px;
    border-radius: 999px;
    background: #f7a100;
    overflow: hidden;
  }

  .mg-bar-principal {
    height: 100%;
    background: #0071b3;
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
    margin-right: 0.3rem;
  }

  .dot-p {
    background: #0071b3;
  }

  .dot-i {
    background: #f7a100;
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
    white-space: nowrap;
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
    color: #0071b3;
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
    color: #0071b3;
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

    .mg-grid {
      grid-template-areas: 'loan' 'result' 'ask';
      grid-template-rows: none;
    }

    .mg-result-card {
      position: static;
    }
  }

  @media (max-width: 640px) {
    .mg-two-col {
      grid-template-columns: 1fr;
    }
  }
</style>
