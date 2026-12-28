<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import CurrencyConverter from '$components/markets/CurrencyConverter.svelte';

  export let data;

  /** The address of Diraco Pay, or empty while it has none. */
  $: payUrl = data.diracoPayUrl;

  let mode: 'personal' | 'business' = 'personal';

  const personalFeatures = [
    {
      kicker: 'Accounts',
      title: 'Four currencies, one total.',
      text: 'Keep dirhams, euros, dollars and pounds next to each other, each with its own account number, and see what everything is worth together in dirham.',
      points: ['An account number for each currency', 'Exchange between your own accounts', 'One total in dirham'],
      screen: 'your-accounts',
      reverse: false
    },
    {
      kicker: 'Cards',
      title: 'Your card, your rules.',
      text: 'Freeze your card with a tap, choose where it works and set limits. Make a separate virtual card for each shop or subscription.',
      points: ['Freeze and unfreeze any time', 'Virtual cards with their own limit', 'Card details only after Face ID'],
      screen: 'card-settings',
      reverse: true
    },
    {
      kicker: 'Send abroad',
      title: 'Know what arrives before you send.',
      text: 'Enter the amount the other person should get. You see the rate, the fee, what you pay and when it arrives.',
      points: ['To people in the UAE and abroad', 'The fee and the arrival time first', 'Scheduled and repeating payments'],
      screen: 'send-abroad',
      reverse: false
    }
  ];

  const businessFeatures = [
    {
      kicker: 'Get paid',
      title: 'Get paid with a link or a QR code.',
      text: 'Send a payment link or put a QR code on your counter. Your customer pays by card, and you have a receipt for your books.',
      points: ['Payment links and QR codes', 'A receipt for every payment', 'Your sales in one list'],
      screen: 'receive-money',
      reverse: false
    },
    {
      kicker: 'Cards for your team',
      title: 'A card and a limit for everyone.',
      text: 'Give people in your team a card with their own monthly limit, and make a separate card for each supplier. Freeze one without touching the others.',
      points: ['A monthly limit per card', 'A virtual card per supplier', 'See who paid what'],
      screen: 'virtual-card',
      reverse: true
    },
    {
      kicker: 'Safety',
      title: 'You decide who may do what.',
      text: 'Let one person look, another prepare payments and a third approve them. Every login and every device is in the list.',
      points: ['Roles for looking, paying and approving', 'A second approval for large payments', 'All logins and devices in one list'],
      screen: 'security',
      reverse: false
    }
  ];

  const everydayScreens = [
    { screen: 'payments', title: 'Payments', text: 'Pay a contact, scan a QR code or pay an invoice.' },
    { screen: 'cards', title: 'Cards', text: 'Your physical and virtual cards, with a lock for each.' },
    { screen: 'spending', title: 'Spending', text: 'What you spent this month, by category.' },
    { screen: 'live-chat', title: 'Help', text: 'Ask a question or report fraud from inside the app.' }
  ];

  $: activeFeatures = mode === 'personal' ? personalFeatures : businessFeatures;
</script>

<SeoHead
  title="Online Banking — Diraco Pay | Arabic Diraco"
  description="Diraco Pay is the banking app we are building: accounts in dirham, euro, dollar and pound, cards, transfers and payment links. It is not open yet."
/>

<div class="bk">
  <!-- Hero (matching DiracoPay design: text + store badges left, dashed grid + real app phone right) -->
  <section class="hero">
    <div class="hero-text">
      <h1>Online banking in one app.</h1>
      <p class="lead">
        Accounts in dirham, euro, dollar and pound, cards, transfers and payment links. That is Diraco Pay, the app we are building.
      </p>
      <p class="not-yet" role="note">
        <strong>Not open yet.</strong> Diraco Pay is not a licensed bank and no real money moves. The pictures show the app as it is
        now, with example names and amounts.
      </p>
      <div class="hero-act">
        <a href="/Banking/card" class="ad-btn ad-btn--auto">Make your card</a>
        <span class="store-badge" dir="ltr">
          <svg class="store-icon" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3Z" />
          </svg>
          <span class="store-text"><small>Coming soon to the</small><strong>App Store</strong></span>
        </span>
        {#if payUrl}
          <a href="{payUrl}/dashboard" target="_blank" rel="noopener noreferrer" class="ad-btn ad-btn--outline ad-btn--auto">Try the test version</a>
        {/if}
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

  <!-- What people can do today. The card maker starts with the same picture. -->
  <section class="bk-own" aria-labelledby="own-h">
    <a class="bk-own-art" href="/Banking/card" tabindex="-1" aria-hidden="true">
      <picture>
        <source media="(min-width: 900px)" srcset="/banking/card/first-wide.webp" />
        <img src="/banking/card/first-phone.webp" alt="" width="1000" height="800" loading="lazy" decoding="async" />
      </picture>
    </a>
    <div class="bk-feature-text">
      <h2 id="own-h">Make your own card.</h2>
      <p>Choose a design, colours and a finish, and put your name on it. Turn it round in 3D, and save it as a picture or a video.</p>
      <a href="/Banking/card" class="ad-btn ad-btn--auto">Make your card</a>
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
      <a href="/support?about=pay#write" class="ad-btn ad-btn--auto">Ask about Diraco Pay</a>
      <a href="/invest" class="ad-btn ad-btn--outline ad-btn--auto">Practise investing</a>
    </div>
  </div>

  {#if data.rates}
    <section class="bk-fx-strip" aria-labelledby="fx-h">
      <div class="bk-fx-copy">
        <h2 id="fx-h">What is it worth today?</h2>
        <p>Real prices, for every visitor. <a href="/markets/currencies">All currencies and gold</a></p>
      </div>
      <CurrencyConverter rates={data.rates} from="EUR" to="AED" codes={['AED', 'EUR', 'USD', 'GBP']} />
    </section>
  {/if}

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
      <h2>For every day</h2>
      <p>Paying, your cards, what you spent, and help when something is wrong.</p>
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
    <h2>Want to know when it opens?</h2>
    <p>Write to us, also when you have a question about accounts or payments for your business. We answer by email.</p>
    <div class="bk-bottom-actions">
      <a href="/support?about=pay#write" class="ad-btn ad-btn--auto">Write to us</a>
      {#if data.canLogIn || data.signedIn}
        <a href="/login?redirectTo=/Banking" class="ad-btn ad-btn--outline ad-btn--auto" data-sveltekit-reload>
          {data.signedIn ? 'Account connected' : 'Sign in with AUTHENTIC'}
        </a>
      {:else}
        <a href="/app" class="ad-btn ad-btn--outline ad-btn--auto">See the Arabic Diraco app</a>
      {/if}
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

  .not-yet {
    margin: 1.25rem 0 0;
    max-width: 28rem;
    padding: 0.875rem 1rem;
    border-radius: 14px;
    background: #fdf6e7;
    font-size: 0.9375rem;
    line-height: 1.55;
    color: #5f4a1b;
  }

  .hero-act {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-top: 1.5rem;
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

  /* Your own card */
  .bk-own {
    display: grid;
    grid-template-columns: 1.15fr 1fr;
    gap: 3.5rem;
    align-items: center;
    padding: 3.5rem var(--gutter);
    border-bottom: 1px solid var(--ad-line);
  }

  .bk-own-art img {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border-radius: var(--radius-xl);
    background: var(--ad-fill);
  }

  .bk-own h2 {
    margin-top: 0;
  }

  .bk-own .ad-btn {
    margin-top: 1.5rem;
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

  /* What currencies are worth */
  .bk-fx-strip {
    display: grid;
    grid-template-columns: 1fr 2.2fr;
    gap: 1.5rem 3rem;
    align-items: start;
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

  .bk-fx-copy a {
    font-weight: 600;
    color: var(--ad-palm);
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
    .bk-own,
    .bk-fx-strip,
    .bk-feature {
      grid-template-columns: 1fr;
    }

    .bk-own {
      gap: 2rem;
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
    .bk-screen-grid {
      grid-template-columns: 1fr;
    }

    .bk-own {
      gap: 1.5rem;
      padding-top: 0;
    }

    .bk-own-art {
      margin-inline: calc(var(--gutter) * -1);
    }

    .bk-own-art img {
      border-radius: 0;
    }
  }
</style>
