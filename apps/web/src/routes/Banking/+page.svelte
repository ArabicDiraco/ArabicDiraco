<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';

  export let data;

  $: payUrl = data.diracoPayUrl;

  let mode: 'personal' | 'business' = 'personal';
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
</script>

<SeoHead
  title="Online Banking | Arabic Diraco"
  description="Arabic Diraco Online Banking for Personal and Business: multi-currency IBAN accounts in AED, EUR, USD and GBP, smart cards, global transfers, and AUTHENTIC security."
/>

<div class="bk">
  <!-- Hero (matching DiracoPay design: text + store badges left, dashed grid + real app phone right) -->
  <section class="hero">
    <div class="hero-text">
      <h1>Online banking in one app.</h1>
      <p class="lead">
        Accounts in dirham, euro, dollar and pound with physical and virtual cards, instant transfers, and biometric AUTHENTIC security.
      </p>
      <p class="lead">
        Connected directly to your Arabic Diraco profile and investments.
      </p>

      <div class="store-badges" aria-label="Download Diraco Banking">
        <a href="{payUrl}/app" target="_blank" rel="noopener noreferrer" class="store-badge" dir="ltr" aria-label="Download on the App Store">
          <svg class="store-icon" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3Z" />
          </svg>
          <span class="store-text">
            <small>Download on the</small>
            <strong>App Store</strong>
          </span>
        </a>
        <a href="{payUrl}/app" target="_blank" rel="noopener noreferrer" class="store-badge" dir="ltr" aria-label="Get it on Google Play">
          <svg class="store-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path fill="#4285F4" d="M3.6 2.4c-.3.3-.5.8-.5 1.4v16.4c0 .6.2 1.1.5 1.4l.1.1 9.2-9.2v-.2L3.7 2.3l-.1.1Z" />
            <path fill="#34A853" d="m16 15.6-3.1-3.1v-.2L16 9.2l.1.1 3.6 2.1c1 .6 1 1.5 0 2.1l-3.6 2.1-.1 0Z" />
            <path fill="#FBBC05" d="m16.1 15.5-3.2-3.2-9.3 9.3c.3.4.9.4 1.6 0l10.9-6.1Z" />
            <path fill="#EA4335" d="M16.1 9.3 5.2 3.2c-.7-.4-1.3-.3-1.6 0l9.3 9.3 3.2-3.2Z" />
          </svg>
          <span class="store-text">
            <small>GET IT ON</small>
            <strong>Google Play</strong>
          </span>
        </a>
      </div>
    </div>

    <div class="hero-art" aria-hidden="true">
      <div class="grid-lines">
        <span class="gl gl-1"></span><span class="gl gl-2"></span><span class="gl gl-3"></span>
        <span class="gl gl-4"></span><span class="gl gl-5"></span><span class="gl gl-6"></span>
      </div>
      <div class="phone">
        <img class="app-screen" src="/banking/app/home.webp" alt="" width="786" height="1704" loading="eager" decoding="async" />
      </div>
    </div>
  </section>

  <!-- Account Mode Strip -->
  <div class="bk-mode-bar">
    <div class="bk-switch" role="tablist" aria-label="Banking type">
      <button type="button" role="tab" aria-selected={mode === 'personal'} on:click={() => (mode = 'personal')}>
        Personal
      </button>
      <button type="button" role="tab" aria-selected={mode === 'business'} on:click={() => (mode = 'business')}>
        Business
      </button>
    </div>
    <div class="bk-mode-links">
      <a href={mode === 'personal' ? `${payUrl}/dashboard` : `${payUrl}/dashboard/business`} target="_blank" rel="noopener noreferrer" class="ad-btn ad-btn--auto">
        {data.signedIn ? 'Open Dashboard' : mode === 'personal' ? 'Open Personal Account' : 'Open Business Account'}
      </a>
      <a href="/invest" class="ad-btn ad-btn--outline ad-btn--auto">Connect with Invest</a>
    </div>
  </div>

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

  /* ---------- Hero (DiracoPay exact design) ---------- */
  .hero {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: center;
    gap: 2rem;
    min-height: 32rem;
    padding: 0 var(--gutter);
    border-bottom: 1px solid var(--ad-line);
    overflow: hidden;
  }

  .hero h1 {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(2.5rem, 4.6vw, 3.5rem);
    line-height: 1.04;
    letter-spacing: -0.035em;
    color: var(--ad-ink);
  }

  .lead {
    margin: 1.25rem 0 0;
    max-width: 26rem;
    color: var(--ad-text);
    line-height: 1.55;
  }

  .store-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 2rem;
  }

  .store-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.55rem 1.1rem;
    min-height: 3.25rem;
    border-radius: 10px;
    background: #0b0d10;
    color: #ffffff;
    border: 1px solid rgba(255, 255, 255, 0.14);
    text-decoration: none;
    transition: transform 140ms ease, background-color 140ms ease;
  }

  .store-badge:hover {
    background: #1b1f25;
    transform: translateY(-1px);
  }

  .store-icon {
    flex: none;
    display: block;
  }

  .store-text {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
    text-align: left;
  }

  .store-text small {
    font-size: 0.62rem;
    font-weight: 500;
    letter-spacing: 0.02em;
    opacity: 0.85;
  }

  .store-text strong {
    font-family: var(--ad-heading-font);
    font-size: 1.05rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    margin-top: 0.1rem;
  }

  .hero-art {
    position: relative;
    align-self: stretch;
    display: flex;
    justify-content: center;
    padding-top: 3.5rem;
  }

  .grid-lines {
    position: absolute;
    inset: 2.5rem -2rem 0;
  }

  .gl {
    position: absolute;
    border: 1px dashed #d9dade;
    border-radius: 2px;
  }

  .gl-1 { left: 0; top: 0; width: 34%; height: 34%; }
  .gl-2 { left: 14%; top: 18%; width: 30%; height: 40%; border-radius: 50%; }
  .gl-3 { right: 0; top: 6%; width: 28%; height: 30%; }
  .gl-4 { left: 4%; top: 52%; width: 40%; height: 30%; }
  .gl-5 { right: 6%; top: 44%; width: 26%; height: 40%; }
  .gl-6 { right: 18%; top: 22%; width: 22%; height: 22%; border-radius: 50%; }

  .phone {
    position: relative;
    width: 18.5rem;
    height: 30rem;
    padding: 0 0.5rem;
    overflow: hidden;
    margin-bottom: -1px;
  }

  .app-screen {
    display: block;
    width: 100%;
    height: auto;
    filter: drop-shadow(0 0 0.5px rgba(16, 24, 40, 0.45));
  }

  .bk-mode-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
    padding: 1.25rem var(--gutter);
    border-bottom: 1px solid var(--ad-line);
    background: #ffffff;
  }

  .bk-switch {
    display: inline-flex;
    padding: 0.22rem;
    border-radius: 999px;
    background: var(--ad-band);
    border: 1px solid var(--ad-line);
  }

  .bk-switch button {
    border: 0;
    background: transparent;
    padding: 0.45rem 1.05rem;
    border-radius: 999px;
    font: inherit;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--ad-muted);
    cursor: pointer;
  }

  .bk-switch button[aria-selected='true'] {
    background: var(--ad-ink);
    color: #ffffff;
  }

  .bk-mode-links {
    display: flex;
    gap: 0.65rem;
    flex-wrap: wrap;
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
  /* The navy of Diraco Pay in the app, from edge to edge on a phone */
  .bk-bottom {
    margin: 3rem var(--gutter) 4rem;
    padding: 4rem var(--gutter);
    border-radius: var(--radius-xl);
    background: var(--pay-navy);
    color: #ffffff;
    text-align: center;
  }

  .bk-bottom :global(.ad-btn) {
    background: #ffffff;
    color: var(--pay-navy);
  }

  .bk-bottom :global(.ad-btn--outline) {
    background: var(--pay-card);
    color: #ffffff;
  }

  @media (max-width: 640px) {
    .bk-bottom {
      margin: 0;
      border-radius: 0;
    }
  }

  .bk-bottom h2 {
    margin: 0;
    color: inherit;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.8rem, 3.2vw, 2.45rem);
    letter-spacing: -0.03em;
  }

  .bk-bottom p {
    margin: 0.75rem auto 0;
    max-width: 36rem;
    color: var(--pay-text);
  }

  .bk-bottom-actions {
    margin-top: 1.75rem;
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  @media (max-width: 900px) {
    .hero,
    .bk-fx-strip,
    .bk-feature {
      grid-template-columns: 1fr;
    }

    .hero {
      padding-top: 2.75rem;
    }

    .hero-art {
      padding-top: 1.5rem;
    }

    .phone {
      height: 24rem;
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
