<script lang="ts">
  import AppScreen from '$lib/components/AppScreen.svelte';
  import Guides from '$lib/components/Guides.svelte';
  import type { PageData } from './$types';

  export let data: PageData;
  /**
   * Diraco Pay home page. Layout: hero with a phone mock-up on a dashed grid, a strip of what
   * you can pay with, a row of guides, three columns with small live-looking previews, and two
   * picture-and-text sections.
   * Colours stay in the house style (DESIGN.md): near-black actions, grey fills, no blue buttons.
   */
  const strip = [
    { title: 'EUR', text: 'Euro' },
    { title: 'AED', text: 'UAE dirham' },
    { title: 'USD', text: 'US dollar' },
    { title: 'Receipt', text: 'Printable, with its own number' },
    { title: 'Search', text: 'By invoice or receipt number' },
    { title: 'Sign in', text: 'With your DIRACO account' }
  ];

  const sampleRows = [
    { label: 'Invoice', value: 'INV-2026-0142' },
    { label: 'Amount', value: '€ 1,250.00' },
    { label: 'Currency', value: 'EUR' },
    { label: 'To', value: 'DIRACO' },
    { label: 'Receipt to', value: 'you@company.com' },
    { label: 'Note', value: 'Part payment' }
  ];

  const sampleReceipts = [
    { ref: 'INV-2026-0142', amount: '€ 1,250.00' },
    { ref: 'INV-2026-0139', amount: 'AED 4,800.00' },
    { ref: 'INV-2026-0131', amount: '$ 2,100.00' },
    { ref: 'INV-2026-0127', amount: '€ 640.00' },
    { ref: 'INV-2026-0118', amount: '€ 9,300.00' },
    { ref: 'INV-2026-0104', amount: '$ 760.00' }
  ];
</script>

<svelte:head>
  <title>Diraco Pay — pay a DIRACO invoice</title>
  <meta name="description" content="Pay a DIRACO invoice online. Enter your invoice number and amount, check the details and keep your receipt." />
</svelte:head>

<div class="frame">
  <!-- Hero -->
  <section class="hero">
    <div class="hero-text">
      <h1>Paying DIRACO invoices made easy.</h1>
      <p class="lead">Pay any DIRACO invoice in euro, dirham or dollar, from any device. <strong>Done in about a minute.</strong></p>
      <p class="lead">For companies and people who receive an invoice from DIRACO.</p>
      <div class="actions">
        <a href="/pay" class="btn">Pay an invoice</a>
        <a href="#how" class="btn btn--secondary">See how it works</a>
      </div>
    </div>

    <div class="hero-art" aria-hidden="true">
      <div class="grid-lines">
        <span class="gl gl-1"></span><span class="gl gl-2"></span><span class="gl gl-3"></span>
        <span class="gl gl-4"></span><span class="gl gl-5"></span><span class="gl gl-6"></span>
      </div>
      <div class="phone">
        <AppScreen src="/app/home.webp" alt="" eager />
      </div>
    </div>
  </section>

  <!-- What you can pay with -->
  <section class="strip">
    <div class="strip-intro">
      <p><strong>Three currencies and every DIRACO invoice</strong> can be paid here today.</p>
      <a href="/help" class="btn btn--secondary btn--small">Read the help <span aria-hidden="true">›</span></a>
    </div>
    <ul class="strip-grid">
      {#each strip as item}
        <li>
          <strong>{item.title}</strong>
          <span>{item.text}</span>
        </li>
      {/each}
    </ul>
  </section>

  <!-- Guides (was the statement) -->
  <div id="how"><Guides posts={data.posts} /></div>

  <!-- Three columns -->
  <section class="cols">
    <div class="col">
      <span class="col-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2.5" /><path d="M9 8h6M9 12h6M9 16h3" /></svg></span>
      <h3>Check before you pay</h3>
      <p>Every detail on one page before you confirm. Go back to change anything. <a href="/pay">Pay an invoice <span aria-hidden="true">›</span></a></p>
      <div class="demo demo-fade" aria-hidden="true">
        <dl class="demo-list">
          {#each sampleRows as row}
            <div><dt>{row.label}</dt><dd>{row.value}</dd></div>
          {/each}
        </dl>
      </div>
    </div>

    <div class="col">
      <span class="col-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg></span>
      <h3>Receipts you can find again</h3>
      <p>Each payment gets a receipt number. Search by invoice or receipt. <a href="/payments">My payments <span aria-hidden="true">›</span></a></p>
      <div class="demo demo-fade" aria-hidden="true">
        <div class="demo-search">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7" /><line x1="20" y1="20" x2="16.2" y2="16.2" /></svg>
          Search receipts…
        </div>
        <ul class="demo-receipts">
          {#each sampleReceipts as r}
            <li><span>{r.ref}</span><span class="tag">{r.amount}</span></li>
          {/each}
        </ul>
      </div>
    </div>

    <div class="col">
      <span class="col-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 1 3.2 6.4L4 20l1.1-3.6A7.9 7.9 0 0 1 4 12z" /></svg></span>
      <h3>Help from real people</h3>
      <p>Questions about an invoice? The DIRACO team helps you with it. <a href="/help">Help <span aria-hidden="true">›</span></a></p>
      <div class="demo chat" aria-hidden="true">
        <p class="bubble in">I paid part of INV-2026-0142 last week. How do I pay the rest?</p>
        <p class="bubble out">Pay the remaining amount with the same invoice number, and add “rest payment” in the note.</p>
        <p class="bubble out">Your receipt numbers keep both payments together.</p>
        <p class="bubble in short">Great, done!</p>
      </div>
    </div>
  </section>
  <!-- Image and text, alternating sides -->
  <section class="feature">
    <div class="feature-art" aria-hidden="true">
      <div class="mini-phone">
        <AppScreen src="/app/transaction.webp" alt="" height={1998} />
      </div>
      <div class="float-card">
        <span class="float-strike">INV-2026-0142</span>
        <span class="float-dot"></span>
        <strong>€ 1,250.00 paid to DIRACO</strong>
      </div>
    </div>
    <div class="feature-text">
      <span class="pill-label"><img src="/favicon.svg" alt="" width="18" height="18" /> DIRACO PAY</span>
      <h2>No paperwork, just a receipt.</h2>
      <p>Enter your invoice number and amount, check everything on one page, and keep a receipt with its own number. Done in about a minute.</p>
      <a href="/pay" class="btn btn--big">Pay an invoice</a>
    </div>
  </section>

  <section class="feature feature--reverse">
    <div class="feature-art" aria-hidden="true">
      <div class="mini-phone">
        <AppScreen src="/app/activity.webp" alt="" />
      </div>
      <div class="float-card">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7" /><line x1="20" y1="20" x2="16.2" y2="16.2" /></svg>
        <strong>Search “0142” finds your receipt</strong>
      </div>
    </div>
    <div class="feature-text">
      <span class="pill-label"><img src="/favicon.svg" alt="" width="18" height="18" /> GET THE APP</span>
      <h2>Your receipts, always at hand.</h2>
      <p>Put Diraco Pay on your home screen. Search by invoice or receipt number, and sign in with your DIRACO account to have your details filled in.</p>
      <a href="/app" class="btn btn--big">Get the App</a>
    </div>
  </section>
</div>

<style>
  /* Thin page rails left and right, as in the reference layout */
  .frame {
    max-width: calc(var(--container-max) + 2px);
    margin: 0 auto;
    border-inline: 1px solid var(--ad-line);
  }

  /* ---------- Hero ---------- */
  .hero {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: center;
    gap: 2rem;
    min-height: 32rem;
    padding: 0 var(--gutter);
    background: var(--ad-band);
    border-bottom: 1px solid var(--ad-line);
    overflow: hidden;
  }

  h1 {
    margin: 0;
    font-size: clamp(2.5rem, 4.6vw, 3.5rem);
    line-height: 1.04;
    letter-spacing: -0.035em;
  }

  .lead {
    margin: 1.25rem 0 0;
    max-width: 26rem;
    color: var(--ad-text);
  }

  .lead strong {
    color: var(--ad-ink);
  }

  .hero .actions {
    margin-top: 2rem;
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












  /* ---------- Strip ---------- */
  .strip {
    display: grid;
    grid-template-columns: 15rem 1fr;
    border-top: 1px solid var(--ad-line);
    border-bottom: 1px solid var(--ad-line);
  }

  .strip-intro {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 1.5rem;
    padding: 2rem var(--gutter) 1.5rem;
    border-right: 1px solid var(--ad-line);
  }

  .strip-intro p {
    margin: 0;
    font-size: 0.9375rem;
    color: var(--ad-muted);
  }

  .strip-intro strong {
    color: var(--ad-ink);
    font-weight: 500;
  }

  .btn--small {
    align-self: flex-start;
    min-height: 2.25rem;
    padding: 0.375rem 0.875rem;
    font-size: 0.875rem;
  }

  .strip-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .strip-grid li {
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 0.25rem;
    min-height: 6.5rem;
    padding: 1rem;
    text-align: center;
    border-right: 1px dashed var(--ad-line);
    border-bottom: 1px dashed var(--ad-line);
  }

  .strip-grid li:nth-child(3n) {
    border-right: 0;
  }

  .strip-grid li:nth-last-child(-n + 3) {
    border-bottom: 0;
  }

  .strip-grid strong {
    font-family: var(--ad-heading-font);
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--ad-ink);
  }

  .strip-grid span {
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  /* ---------- Three columns ---------- */
  .cols {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
  }

  .col {
    display: flex;
    flex-direction: column;
    padding: 3rem var(--gutter) 0;
    border-right: 1px dashed var(--ad-line);
    overflow: hidden;
  }

  .col:last-child {
    border-right: 0;
  }

  .col-icon {
    display: inline-flex;
    width: 1.75rem;
    height: 1.75rem;
    margin-bottom: 1.75rem;
    color: var(--ad-ink);
  }

  .col h3 {
    margin: 0 0 0.625rem;
    font-size: 1rem;
  }

  .col > p {
    margin: 0;
    font-size: 0.9375rem;
    color: var(--ad-muted);
  }

  .col > p a {
    color: var(--ad-ink);
    font-weight: 500;
    text-decoration: none;
  }

  .col > p a:hover {
    text-decoration: underline;
  }

  .demo {
    position: relative;
    margin-top: 2rem;
    height: 19rem;
  }

  .demo-fade {
    overflow: hidden;
  }

  .demo-list {
    margin: 0;
    font-size: 0.875rem;
  }

  .demo-list div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.625rem 0;
    border-bottom: 1px dashed var(--ad-line);
  }

  .demo-list dt {
    color: var(--ad-muted);
  }

  .demo-list dd {
    margin: 0;
    color: var(--ad-ink);
    font-weight: 500;
  }

  .demo-search {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 12rem;
    margin: 0 auto 0.75rem;
    padding: 0.375rem 0.875rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .demo-receipts {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.875rem;
  }

  .demo-receipts li {
    display: flex;
    justify-content: space-between;
    padding: 0.5rem 0;
    color: var(--ad-ink);
  }

  .tag {
    padding: 0 0.5rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-size: 0.75rem;
    color: var(--ad-muted);
    font-variant-numeric: tabular-nums;
  }

  .chat {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }

  .bubble {
    max-width: 85%;
    margin: 0;
    padding: 0.625rem 0.875rem;
    border-radius: 14px;
    font-size: 0.8125rem;
    line-height: 1.45;
  }

  .bubble.in {
    align-self: flex-start;
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    color: var(--ad-text);
  }

  .bubble.out {
    align-self: flex-end;
    background: var(--ad-ink);
    color: #ffffff;
  }

  .bubble.short {
    max-width: none;
  }

  /* ---------- Image and text sections ---------- */
  .feature {
    display: grid;
    grid-template-columns: 1.1fr 1fr;
    align-items: center;
    gap: 3.5rem;
    padding: 5rem var(--gutter);
    border-top: 1px dashed var(--ad-line);
  }

  .feature--reverse .feature-art {
    order: 2;
  }

  .feature-art {
    position: relative;
    display: flex;
    justify-content: center;
    height: 27rem;
    padding-top: 2.5rem;
    border-radius: var(--radius-xl);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line);
    overflow: hidden;
  }

  .mini-phone {
    width: 16.5rem;
    padding: 0 0.5rem;
  }














  /* card that floats over the phone, wider than it */
  .float-card {
    position: absolute;
    left: 50%;
    top: 66%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 1rem 1.25rem;
    border-radius: var(--radius-lg);
    background: #ffffff;
    border: 1px solid var(--ad-border);
    font-size: 0.875rem;
    white-space: nowrap;
    color: var(--ad-ink);
  }

  .feature--reverse .float-card {
    top: 46%;
  }

  .float-strike {
    color: var(--ad-muted);
    text-decoration: line-through;
  }

  .float-dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--ad-success);
  }

  .pill-label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.375rem 0.875rem;
    border: 1px solid var(--ad-card-line);
    border-radius: 999px;
    font-size: 0.8125rem;
    letter-spacing: 0.06em;
    color: var(--ad-muted);
  }

  .pill-label img {
    border-radius: 4px;
  }

  .feature-text h2 {
    margin: 1.5rem 0 0;
    font-size: clamp(2rem, 3.6vw, 3rem);
    line-height: 1.08;
    letter-spacing: -0.03em;
  }

  .feature-text p {
    margin: 1.25rem 0 2rem;
    max-width: 30rem;
    font-size: 1.0625rem;
    color: var(--ad-muted);
  }

  .btn--big {
    min-height: 3.25rem;
    padding: 0.875rem 1.75rem;
    font-size: 1.0625rem;
  }

  /* ---------- Smaller screens ---------- */
  @media (max-width: 900px) {
    .hero {
      grid-template-columns: 1fr;
    }

    /* small screens: picture first, then the text and the buttons underneath */
    .hero {
      gap: 0;
      padding-top: 0;
      padding-bottom: 3rem;
    }

    .hero-art {
      order: -1;
      height: 24rem;
      padding-top: 2rem;
      margin-inline: calc(-1 * var(--gutter));
      overflow: hidden;
      border-bottom: 1px solid var(--ad-line);
    }

    .hero-text {
      padding-top: 2.5rem;
    }

    .strip {
      grid-template-columns: 1fr;
    }

    .strip-intro {
      border-right: 0;
      border-bottom: 1px solid var(--ad-line);
    }

    .cols {
      grid-template-columns: 1fr;
    }

    .col {
      border-right: 0;
      border-bottom: 1px dashed var(--ad-line);
    }

    .demo {
      height: 15rem;
    }

    .feature {
      grid-template-columns: 1fr;
      gap: 2rem;
      padding-block: 3rem;
    }

    /* text first on small screens isn't needed: image on top, like the reference */
    .feature--reverse .feature-art {
      order: 0;
    }
  }

  @media (max-width: 640px) {
    .frame {
      border-inline: 0;
    }

    .hero .actions .btn {
      width: 100%;
    }

    .strip-grid {
      grid-template-columns: repeat(2, 1fr);
    }

    .strip-grid li,
    .strip-grid li:nth-child(3n),
    .strip-grid li:nth-last-child(-n + 3) {
      border-right: 1px dashed var(--ad-line);
      border-bottom: 1px dashed var(--ad-line);
    }

    .strip-grid li:nth-child(2n) {
      border-right: 0;
    }

    .strip-grid li:nth-last-child(-n + 2) {
      border-bottom: 0;
    }


    /* big picture panel runs edge to edge with square corners (DESIGN.md) */
    .feature-art {
      margin-inline: calc(-1 * var(--gutter));
      height: 23rem;
      border-radius: 0;
      border-inline: 0;
    }

    .float-card {
      top: 72%;
      font-size: 0.8125rem;
      padding: 0.875rem 1rem;
    }

    .feature-text .btn {
      width: 100%;
    }
  }
</style>
