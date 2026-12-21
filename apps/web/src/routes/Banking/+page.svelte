<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';

  export let data;

  $: payUrl = data.diracoPayUrl;

  let mode: 'personal' | 'business' = 'personal';
  let activeCurrency: 'AED' | 'EUR' | 'USD' | 'GBP' = 'AED';
  let convertAmount = 1000;
  let fromCur: 'AED' | 'EUR' | 'USD' | 'GBP' = 'EUR';
  let toCur: 'AED' | 'EUR' | 'USD' | 'GBP' = 'AED';

  const RATES_USD: Record<'AED' | 'EUR' | 'USD' | 'GBP', number> = {
    USD: 1,
    AED: 3.6725,
    EUR: 0.92,
    GBP: 0.79
  };

  $: converted = (() => {
    const amt = Number(convertAmount);
    if (!Number.isFinite(amt) || amt <= 0) return 0;
    const inUsd = amt / RATES_USD[fromCur];
    return inUsd * RATES_USD[toCur];
  })();

  const ACCOUNTS: Record<
    'AED' | 'EUR' | 'USD' | 'GBP',
    { label: string; symbol: string; iban: string; sample: string; routing: string }
  > = {
    AED: { label: 'UAE Dirham', symbol: 'AED', iban: 'AE48 0330 0000 1094 8210 001', sample: 'AED 42,850.00', routing: 'Local UAE transfers · Instant' },
    EUR: { label: 'Euro Account', symbol: '€', iban: 'NL62 DIRA 0419 8821 04', sample: '€ 14,290.50', routing: 'SEPA Instant · Zero monthly fee' },
    USD: { label: 'US Dollar', symbol: '$', iban: 'US84 DIRA 0021 9044 7712', sample: '$ 19,640.00', routing: 'SWIFT & ACH · Transparent FX' },
    GBP: { label: 'British Pound', symbol: '£', iban: 'GB29 DIRA 6016 1331 9268 19', sample: '£ 8,410.00', routing: 'Faster Payments · UK sort code' }
  };

  const personalFeatures = [
    {
      kicker: 'Multi-currency accounts',
      title: 'Four currencies, one clear view.',
      text: 'Hold UAE dirham, euro, US dollar and British pound side by side—each with its own IBAN and live consolidated balance.',
      points: ['Dedicated IBAN per currency', 'Zero monthly account maintenance fee', 'Instant internal exchange at live rates'],
      screen: 'your-accounts',
      reverse: false
    },
    {
      kicker: 'Cards & controls',
      title: 'Physical and virtual cards built around you.',
      text: 'Issue a virtual card in seconds for online shopping or travel, freeze any card instantly, and set per-card spending limits.',
      points: ['One-tap freeze & unfreeze', 'Single-use & subscription virtual cards', 'Card numbers protected behind Face ID'],
      screen: 'card-settings',
      reverse: true
    },
    {
      kicker: 'Global transfers',
      title: 'Send abroad with zero guesswork.',
      text: 'See the exact exchange rate, transfer fee, and estimated arrival time before you confirm—whether paying family or moving funds.',
      points: ['UAE domestic & international beneficiaries', 'Upfront rate & arrival estimate', 'Scheduled and recurring transfers'],
      screen: 'send-abroad',
      reverse: false
    }
  ];

  const businessFeatures = [
    {
      kicker: 'Accept payments',
      title: 'Get paid by link, QR, card or wallet.',
      text: 'Share instant payment links or counter QR codes and accept cards, Apple Pay, Google Pay, iDEAL, Wero, and digital assets with automatic receipts.',
      points: ['Instant payment links & counter QR codes', 'Automatic PDF receipts for bookkeeping', 'Real-time sales & settlement tracking'],
      screen: 'receive-money',
      reverse: false
    },
    {
      kicker: 'Team cards & spend',
      title: 'Cards and budgets for every department.',
      text: 'Issue physical or virtual company cards with custom monthly limits per employee or vendor subscription, and freeze any card without affecting the rest.',
      points: ['Individual monthly limits per team card', 'Dedicated virtual cards per vendor', 'Real-time spend alerts & approvals'],
      screen: 'virtual-card',
      reverse: true
    },
    {
      kicker: 'Treasury & security',
      title: 'Role-based access and full audit trail.',
      text: 'Assign viewer, finance, or approver roles across your organization with AUTHENTIC biometric sign-in and full device login history.',
      points: ['Granular team roles & payment approvals', 'Supplier payouts in AED, EUR, USD & GBP', 'Direct debit controls & KYB verified'],
      screen: 'security',
      reverse: false
    }
  ];

  const everydayScreens = [
    { screen: 'payments', title: 'Instant transfers', text: 'Pay contacts, scan a QR code, or settle invoices in seconds.' },
    { screen: 'cards', title: 'Smart cards', text: 'Manage physical and digital cards with instant lock controls.' },
    { screen: 'spending', title: 'Spending insights', text: 'Track monthly outgoings by category in real time.' },
    { screen: 'live-chat', title: '24/7 direct support', text: 'Reach a real advisor or report suspicious activity immediately.' }
  ];

  $: activeFeatures = mode === 'personal' ? personalFeatures : businessFeatures;
  $: currentAcc = ACCOUNTS[activeCurrency];
</script>

<SeoHead
  title="Online Banking — Arabic Diraco"
  description="Arabic Diraco Online Banking for Personal and Business: multi-currency IBAN accounts in AED, EUR, USD and GBP, smart cards, global transfers, and AUTHENTIC security."
/>

<div class="bk">
  <!-- Hero -->
  <section class="bk-hero">
    <div class="bk-hero-copy">
      <div class="bk-switch" role="tablist" aria-label="Banking type">
        <button type="button" role="tab" aria-selected={mode === 'personal'} on:click={() => (mode = 'personal')}>
          Personal Banking
        </button>
        <button type="button" role="tab" aria-selected={mode === 'business'} on:click={() => (mode = 'business')}>
          Business Banking
        </button>
      </div>

      {#if mode === 'personal'}
        <h1>Modern banking across four currencies.</h1>
        <p class="bk-lead">
          Personal accounts in AED, EUR, USD and GBP with virtual &amp; physical cards, instant transfers, and biometric AUTHENTIC security — connected directly to your Arabic Diraco profile and investments.
        </p>
      {:else}
        <h1>Treasury, cards and payouts for growing companies.</h1>
        <p class="bk-lead">
          Accept customer payments by link or QR, issue controlled team cards, pay global suppliers in their currency, and manage approvals in one unified workspace.
        </p>
      {/if}

      <div class="bk-cta-row">
        <a
          class="ad-btn ad-btn--auto"
          href={mode === 'personal' ? `${payUrl}/dashboard` : `${payUrl}/dashboard/business`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {data.signedIn ? 'Open Banking Dashboard' : mode === 'personal' ? 'Open Personal Account' : 'Open Business Account'}
        </a>
        <a class="ad-btn ad-btn--outline ad-btn--auto" href="/invest">Connect with Invest</a>
      </div>

      <!-- App Store & Google Play download badges -->
      <div class="store-badges" aria-label="Download the Diraco Banking app">
        <a href="{payUrl}/app" target="_blank" rel="noopener noreferrer" class="store-badge" aria-label="Download on the App Store">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3Z" />
          </svg>
          <span><small>Download on the</small><strong>App Store</strong></span>
        </a>
        <a href="{payUrl}/app" target="_blank" rel="noopener noreferrer" class="store-badge" aria-label="Get it on Google Play">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path fill="#4285F4" d="M3.6 2.4c-.3.3-.5.8-.5 1.4v16.4c0 .6.2 1.1.5 1.4l.1.1 9.2-9.2v-.2L3.7 2.3l-.1.1Z" />
            <path fill="#34A853" d="m16 15.6-3.1-3.1v-.2L16 9.2l.1.1 3.6 2.1c1 .6 1 1.5 0 2.1l-3.6 2.1-.1 0Z" />
            <path fill="#FBBC05" d="m16.1 15.5-3.2-3.2-9.3 9.3c.3.4.9.4 1.6 0l10.9-6.1Z" />
            <path fill="#EA4335" d="M16.1 9.3 5.2 3.2c-.7-.4-1.3-.3-1.6 0l9.3 9.3 3.2-3.2Z" />
          </svg>
          <span><small>GET IT ON</small><strong>Google Play</strong></span>
        </a>
      </div>
    </div>

    <!-- Interactive Account & Card Preview -->
    <div class="bk-stage">
      <div class="bk-card-stack">
        <div class="bk-metal-card" aria-label="Diraco Card preview">
          <div class="bk-card-top">
            <span class="bk-card-brand">ARABIC DIRACO</span>
            <span class="bk-card-tier">{mode === 'personal' ? 'PERSONAL' : 'BUSINESS'}</span>
          </div>
          <div class="bk-card-chip" aria-hidden="true"></div>
          <div class="bk-card-num">•••• &nbsp;•••• &nbsp;•••• &nbsp;4821</div>
          <div class="bk-card-bot">
            <span>{data.user?.displayName || 'Account Holder'}</span>
            <span>MULTI-CURRENCY</span>
          </div>
        </div>

        <div class="bk-acc-panel">
          <div class="bk-cur-tabs" role="tablist" aria-label="Account currency">
            {#each ['AED', 'EUR', 'USD', 'GBP'] as cur}
              <button
                type="button"
                role="tab"
                aria-selected={activeCurrency === cur}
                on:click={() => (activeCurrency = cur as 'AED' | 'EUR' | 'USD' | 'GBP')}
              >
                {cur}
              </button>
            {/each}
          </div>
          <div class="bk-acc-main">
            <span class="bk-acc-label">{currentAcc.label}</span>
            <strong class="bk-acc-bal">{currentAcc.sample}</strong>
            <code class="bk-acc-iban">{currentAcc.iban}</code>
            <span class="bk-acc-route">{currentAcc.routing}</span>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Live FX & Capabilities Bar -->
  <section class="bk-fx-strip" aria-label="Live currency converter">
    <div class="bk-fx-copy">
      <h2>Transparent currency exchange</h2>
      <p>Move funds between AED, EUR, USD and GBP instantly with clear rates before you confirm.</p>
    </div>
    <div class="bk-fx-box">
      <div class="bk-fx-field">
        <label for="fx-amt">You send</label>
        <div class="bk-fx-input-row">
          <input id="fx-amt" type="number" min="1" step="any" bind:value={convertAmount} />
          <select bind:value={fromCur} aria-label="From currency">
            <option value="EUR">EUR</option>
            <option value="AED">AED</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
          </select>
        </div>
      </div>
      <span class="bk-fx-eq" aria-hidden="true">→</span>
      <div class="bk-fx-field">
        <label for="fx-out">Recipient gets</label>
        <div class="bk-fx-input-row">
          <output id="fx-out">{converted.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</output>
          <select bind:value={toCur} aria-label="To currency">
            <option value="AED">AED</option>
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
          </select>
        </div>
      </div>
    </div>
  </section>

  <!-- Mode-aware Feature Sections with real app screens -->
  {#each activeFeatures as f}
    <section class="bk-feature" class:reverse={f.reverse}>
      <div class="bk-feature-art" aria-hidden="true">
        <div class="bk-phone">
          <img src="/banking/app/{f.screen}.webp" alt="" width="786" height="1704" loading="lazy" decoding="async" />
        </div>
      </div>
      <div class="bk-feature-text">
        <span class="bk-kicker">{f.kicker}</span>
        <h2>{f.title}</h2>
        <p>{f.text}</p>
        <ul class="bk-checks">
          {#each f.points as pt}
            <li>{pt}</li>
          {/each}
        </ul>
      </div>
    </section>
  {/each}

  <!-- 4-Screen Everyday App Row -->
  <section class="bk-screens">
    <div class="bk-screens-head">
      <h2>Built for everyday control</h2>
      <p>Your accounts, cards, spending breakdown and direct human support—unified inside the Diraco app.</p>
    </div>
    <ul class="bk-screen-grid">
      {#each everydayScreens as item}
        <li>
          <div class="bk-shot">
            <img src="/banking/app/{item.screen}.webp" alt={item.title} width="786" height="1704" loading="lazy" decoding="async" />
          </div>
          <h3>{item.title}</h3>
          <p>{item.text}</p>
        </li>
      {/each}
    </ul>
  </section>

  <!-- Bottom CTA -->
  <section class="bk-bottom">
    <h2>Start banking with Arabic Diraco.</h2>
    <p>Sign in once with AUTHENTIC to access your banking dashboard, markets watchlist, HomeNet real estate, and app investment orders.</p>
    <div class="bk-bottom-actions">
      <a href="{payUrl}/dashboard" target="_blank" rel="noopener noreferrer" class="ad-btn ad-btn--auto">Go to Banking Dashboard</a>
      <a href="/login?redirectTo=/Banking" class="ad-btn ad-btn--outline ad-btn--auto" data-sveltekit-reload>
        {data.signedIn ? 'Account connected' : 'Sign in with AUTHENTIC'}
      </a>
    </div>
  </section>
</div>

<style>
  .bk {
    color: var(--ad-ink);
  }

  .bk-hero {
    display: grid;
    grid-template-columns: 1.1fr 0.95fr;
    gap: 2.5rem;
    align-items: center;
    padding: 3.25rem var(--gutter) 3.75rem;
    background: var(--ad-band);
    border-bottom: 1px solid var(--ad-line);
  }

  .bk-switch {
    display: inline-flex;
    padding: 0.22rem;
    border-radius: 999px;
    background: #ffffff;
    border: 1px solid var(--ad-line);
    margin-bottom: 1.4rem;
  }

  .bk-switch button {
    border: 0;
    background: transparent;
    padding: 0.45rem 1rem;
    border-radius: 999px;
    font: inherit;
    font-size: 0.85rem;
    font-weight: 700;
    color: var(--ad-muted);
    cursor: pointer;
  }

  .bk-switch button[aria-selected='true'] {
    background: var(--ad-ink);
    color: #ffffff;
  }

  .bk-hero h1 {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(2.2rem, 4.1vw, 3.25rem);
    font-weight: 800;
    line-height: 1.06;
    letter-spacing: -0.03em;
    color: var(--ad-ink);
  }

  .bk-lead {
    margin: 1.15rem 0 0;
    max-width: 31rem;
    font-size: 1.02rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .bk-cta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.7rem;
    margin-top: 1.75rem;
  }

  .store-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
    margin-top: 1.25rem;
  }

  .store-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.48rem 1rem;
    min-height: 3rem;
    border-radius: var(--radius-md, 10px);
    background: #121417;
    color: #ffffff;
    text-decoration: none;
    transition: transform 0.14s ease, background 0.14s ease;
  }

  .store-badge:hover {
    background: #23272e;
    transform: translateY(-1px);
  }

  .store-badge span {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
  }

  .store-badge small {
    font-size: 0.6rem;
    opacity: 0.82;
  }

  .store-badge strong {
    font-family: var(--ad-heading-font);
    font-size: 0.95rem;
    margin-top: 0.08rem;
  }

  /* Interactive Card & Account Stage */
  .bk-stage {
    display: flex;
    justify-content: center;
  }

  .bk-card-stack {
    width: 100%;
    max-width: 24.5rem;
    display: grid;
    gap: 1rem;
  }

  .bk-metal-card {
    padding: 1.45rem 1.5rem;
    border-radius: var(--radius-xl, 18px);
    background: linear-gradient(135deg, #121417 0%, #262b33 100%);
    color: #ffffff;
    display: grid;
    gap: 1.15rem;
    box-shadow: 0 18px 36px rgba(18, 20, 23, 0.18);
  }

  .bk-card-top,
  .bk-card-bot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    opacity: 0.85;
  }

  .bk-card-chip {
    width: 2.5rem;
    height: 1.85rem;
    border-radius: 6px;
    background: linear-gradient(135deg, #e2d1a7, #b99b5b);
  }

  .bk-card-num {
    font-family: 'JetBrains Mono', monospace;
    font-size: 1.05rem;
    letter-spacing: 0.12em;
  }

  .bk-acc-panel {
    padding: 1.15rem 1.25rem;
    border-radius: var(--radius-xl, 18px);
    background: #ffffff;
    border: 1px solid var(--ad-line);
    display: grid;
    gap: 0.9rem;
  }

  .bk-cur-tabs {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.35rem;
    padding: 0.2rem;
    border-radius: 999px;
    background: var(--ad-band);
  }

  .bk-cur-tabs button {
    border: 0;
    background: transparent;
    padding: 0.35rem 0.5rem;
    border-radius: 999px;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--ad-muted);
    cursor: pointer;
  }

  .bk-cur-tabs button[aria-selected='true'] {
    background: var(--ad-ink);
    color: #ffffff;
  }

  .bk-acc-main {
    display: grid;
    gap: 0.25rem;
  }

  .bk-acc-label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  .bk-acc-bal {
    font-family: var(--ad-heading-font);
    font-size: 1.65rem;
    font-weight: 800;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .bk-acc-iban {
    font-size: 0.78rem;
    color: var(--ad-muted);
    background: var(--ad-band);
    padding: 0.3rem 0.55rem;
    border-radius: 6px;
    width: fit-content;
    margin-top: 0.2rem;
  }

  .bk-acc-route {
    font-size: 0.8rem;
    color: #16a34a;
    font-weight: 600;
    margin-top: 0.2rem;
  }

  /* FX Strip */
  .bk-fx-strip {
    display: grid;
    grid-template-columns: 1fr 1.35fr;
    gap: 2rem;
    align-items: center;
    padding: 2.5rem var(--gutter);
    border-bottom: 1px solid var(--ad-line);
  }

  .bk-fx-copy h2 {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: 1.45rem;
  }

  .bk-fx-copy p {
    margin: 0.4rem 0 0;
    color: var(--ad-muted);
    font-size: 0.9375rem;
  }

  .bk-fx-box {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    gap: 0.85rem;
    align-items: end;
    padding: 1rem;
    border-radius: var(--radius-xl, 18px);
    background: var(--ad-band);
  }

  .bk-fx-field {
    display: grid;
    gap: 0.35rem;
  }

  .bk-fx-field label {
    font-size: 0.75rem;
    font-weight: 700;
    color: var(--ad-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .bk-fx-input-row {
    display: flex;
    align-items: center;
    background: #ffffff;
    border: 1px solid var(--ad-line);
    border-radius: var(--radius-md, 10px);
    padding: 0.25rem 0.35rem 0.25rem 0.75rem;
    gap: 0.5rem;
  }

  .bk-fx-input-row input,
  .bk-fx-input-row output {
    flex: 1;
    min-width: 0;
    border: 0;
    background: transparent;
    font-family: var(--ad-heading-font);
    font-size: 1.05rem;
    font-weight: 700;
    color: var(--ad-ink);
    outline: none;
    font-variant-numeric: tabular-nums;
  }

  .bk-fx-input-row select {
    border: 0;
    background: var(--ad-band);
    padding: 0.4rem 0.55rem;
    border-radius: 6px;
    font: inherit;
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--ad-ink);
    cursor: pointer;
  }

  .bk-fx-eq {
    padding-bottom: 0.55rem;
    font-weight: 800;
    color: var(--ad-muted);
  }

  /* Features */
  .bk-feature {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 3.5rem;
    align-items: center;
    padding: 4.25rem var(--gutter);
    border-bottom: 1px dashed var(--ad-line);
  }

  .bk-feature.reverse .bk-feature-art {
    order: 2;
  }

  .bk-feature-art {
    display: flex;
    justify-content: center;
    height: 26rem;
    padding-top: 2.25rem;
    border-radius: var(--radius-xl, 18px);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line, var(--ad-line));
    overflow: hidden;
  }

  .bk-phone {
    width: 16rem;
    padding: 0 0.5rem;
  }

  .bk-phone img,
  .bk-shot img {
    display: block;
    width: 100%;
    height: auto;
    filter: drop-shadow(0 0 0.5px rgba(16, 24, 40, 0.45));
  }

  .bk-kicker {
    display: inline-block;
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    background: var(--ad-band);
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--ad-muted);
  }

  .bk-feature-text h2 {
    margin: 0.9rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.85rem, 3.2vw, 2.5rem);
    font-weight: 800;
    line-height: 1.08;
    letter-spacing: -0.03em;
  }

  .bk-feature-text p {
    margin: 1rem 0 0;
    font-size: 1.02rem;
    line-height: 1.6;
    color: var(--ad-muted);
    max-width: 30rem;
  }

  .bk-checks {
    list-style: none;
    margin: 1.35rem 0 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }

  .bk-checks li {
    position: relative;
    padding-left: 1.45rem;
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .bk-checks li::before {
    content: '✓';
    position: absolute;
    left: 0;
    color: #16a34a;
    font-weight: 800;
  }

  /* 4-Screen Row */
  .bk-screens {
    padding: 4rem var(--gutter);
    border-bottom: 1px dashed var(--ad-line);
  }

  .bk-screens-head {
    max-width: 38rem;
    margin-bottom: 2rem;
  }

  .bk-screens-head h2 {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.75rem, 3vw, 2.35rem);
    font-weight: 800;
    letter-spacing: -0.025em;
  }

  .bk-screens-head p {
    margin: 0.65rem 0 0;
    color: var(--ad-muted);
  }

  .bk-screen-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 1.5rem 1.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .bk-shot {
    height: 20.5rem;
    padding: 1.25rem 1.25rem 0;
    border-radius: var(--radius-lg, 14px);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line, var(--ad-line));
    overflow: hidden;
  }

  .bk-screen-grid h3 {
    margin: 0.95rem 0 0.25rem;
    font-size: 1rem;
  }

  .bk-screen-grid p {
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  /* Bottom CTA */
  .bk-bottom {
    padding: 4rem var(--gutter);
    text-align: center;
  }

  .bk-bottom h2 {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.8rem, 3.2vw, 2.45rem);
    letter-spacing: -0.03em;
  }

  .bk-bottom p {
    margin: 0.75rem auto 0;
    max-width: 36rem;
    color: var(--ad-muted);
  }

  .bk-bottom-actions {
    margin-top: 1.75rem;
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  @media (max-width: 900px) {
    .bk-hero,
    .bk-fx-strip,
    .bk-feature {
      grid-template-columns: 1fr;
    }

    .bk-feature.reverse .bk-feature-art {
      order: 0;
    }

    .bk-screen-grid {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  @media (max-width: 640px) {
    .bk-fx-box {
      grid-template-columns: 1fr;
    }

    .bk-fx-eq {
      display: none;
    }

    .bk-screen-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
