<script lang="ts">
  function formatPrice(p: { price: number; pricePeriod?: string }): string {
    const num = `AED ${Math.round(p.price).toLocaleString('en-US')}`;
    if (p.pricePeriod === 'month') return `${num} / mo`;
    if (p.pricePeriod === 'year') return `${num} / yr`;
    return num;
  }

  export let data;
  export let form;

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

<svelte:head>
  <title>Dubai Mortgage Calculator (AED) | HomeNet (homenet.ae)</title>
  <meta
    name="description"
    content="Calculate your Dubai monthly mortgage payment in AED, down payment, and DLD fees with HomeNet Dubai mortgage specialists."
  />
</svelte:head>

<section class="mg-hero">
  <div class="mg-hero-inner">
    <p class="ad-kicker">HomeNet Dubai · AED Mortgage Calculator</p>
    <h1>Calculate your Dubai mortgage</h1>
    <p class="mg-sub">
      Estimate your monthly AED repayments, UAE down payment, and Dubai Land Department (DLD) transfer fees, and request pre-approval from our Dubai desk.
    </p>
  </div>
</section>

<div class="mg-body">
  <div class="mg-grid">
    <!-- Left: Interactive AED Calculator Controls -->
    <section class="ad-card mg-calc-card">
      <div class="mg-card-head">
        <h2>Dubai loan details</h2>
        <span class="mg-aed-pill">AED only · Dubai</span>
      </div>

      <div class="mg-residency">
        <span class="mg-label">Buyer profile (UAE Central Bank LTV)</span>
        <div class="mg-res-pills">
          {#each ['UAE National', 'UAE Resident', 'Non-Resident'] as r}
            <button
              type="button"
              class="ad-chip"
              class:active={residency === r}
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

    <!-- Right: Live AED Payment Summary + Pre-Approval Form -->
    <aside class="mg-side">
      <div class="ad-card mg-result-card">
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
            <dt>Est. DLD &amp; trustee fees (4% + AED 4.2k)</dt>
            <dd>{fmt(dldFees)}</dd>
          </div>
          <div>
            <dt>Recommended monthly income</dt>
            <dd>{fmt(minMonthlyIncome)}+</dd>
          </div>
        </dl>
      </div>

      <div class="ad-card mg-apply-card">
        <p class="ad-kicker">Dubai Mortgage Desk</p>
        <h3>Get mortgage pre-approval</h3>
        <p class="mg-apply-sub">Request a tailored UAE bank rate quote and pre-approval call from our Dubai desk.</p>

        {#if form?.sent}
          <div class="ad-alert ad-alert--success">
            Your Dubai mortgage pre-approval request has been submitted. A HomeNet specialist will contact you shortly.
          </div>
        {:else}
          {#if form?.error}
            <div class="ad-alert ad-alert--error">{form.error}</div>
          {/if}
          <form method="POST" action="?/apply" class="mg-form">
            <input type="hidden" name="propertyPrice" value={Math.round(propertyPrice)} />
            <input type="hidden" name="downPaymentPct" value={downPaymentPct} />
            <input type="hidden" name="years" value={years} />
            <input type="hidden" name="residency" value={residency} />

            <label>
              <span>Full name</span>
              <input class="ad-input" name="name" required value={form?.values?.name ?? ''} placeholder="Your full name" />
            </label>
            <label>
              <span>Email address</span>
              <input class="ad-input" type="email" name="email" required value={form?.values?.email ?? ''} placeholder="you@example.com" />
            </label>
            <label>
              <span>UAE / Mobile phone</span>
              <input class="ad-input" name="phone" value={form?.values?.phone ?? ''} placeholder="+971 50 000 0000" />
            </label>
            <label>
              <span>Notes (optional)</span>
              <textarea class="ad-input" name="notes" rows="2" placeholder="Preferred Dubai district, fixed vs. variable rate…">{form?.values?.notes ?? ''}</textarea>
            </label>
            <button type="submit" class="mg-cta-btn">Request pre-approval</button>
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
    background: #f7a100;
    color: #121417;
    font-size: 0.94rem;
    font-weight: 700;
    cursor: pointer;
  }

  .mg-cta-btn:hover {
    background: #e29200;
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
  }

  @media (max-width: 640px) {
    .mg-two-col {
      grid-template-columns: 1fr;
    }
  }
</style>
