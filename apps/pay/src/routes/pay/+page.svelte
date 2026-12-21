<script lang="ts">
  import AppScreen from '$lib/components/AppScreen.svelte';
</script>

<svelte:head>
  <title>Pay an invoice — Diraco Pay</title>
</svelte:head>

<div class="frame">
  <section class="split-hero">
    <div>
      <p class="kicker">Diraco Pay</p>
      <h1>Pay an invoice in the app</h1>
      <p class="lead">You pay DIRACO invoices in the Diraco Pay app. Enter the invoice details, check everything, confirm, and keep your receipt in the app.</p>
      <ul class="checks">
        <li>No card details to type in</li>
        <li>A clear review before you confirm</li>
        <li>A receipt with its own number</li>
      </ul>
      <div class="actions">
        <a href="/app" class="btn btn--big">Get the App</a>
        <a href="#how" class="btn btn--secondary btn--big">How paying works</a>
      </div>
    </div>

    <div class="app-shot">
      <div class="phone">
        <AppScreen src="/app/pay-a-link.webp" alt="The Diraco Pay app on the Pay a link screen: scan the QR code on your invoice, or paste the payment link" eager />
      </div>
      <div class="float-card"><span class="dot"></span>Review before you confirm</div>
    </div>
  </section>

  <section id="how" aria-labelledby="how-title">
    <div class="how-head">
      <h2 id="how-title">How paying works</h2>
      <p>Three short steps in the Diraco Pay app. Nothing is paid until you confirm on the review screen, and you can go back to change anything.</p>
    </div>
    <div class="how">
      <div class="how-col">
        <span class="how-num">1</span>
        <h3>Enter the details</h3>
        <p>Your invoice number, the amount and currency, and the email for your receipt. A link from the invoice fills in the number.</p>
        <div class="how-demo" aria-hidden="true">
          <div class="mock-field"><span>Invoice or reference number</span><b>INV-2026-0142</b></div>
          <div class="mock-field"><span>Amount</span><b>1,250.00</b></div>
          <div class="mock-chips"><i class="on">EUR</i><i>AED</i><i>USD</i></div>
          <div class="mock-field"><span>Email for the receipt</span><b>you@company.com</b></div>
        </div>
      </div>
      <div class="how-col">
        <span class="how-num">2</span>
        <h3>Check and confirm</h3>
        <p>Everything on one page: amount, invoice, who pays and where the receipt goes. Change details, or confirm.</p>
        <div class="how-demo" aria-hidden="true">
          <p class="mock-kicker">You pay</p>
          <p class="mock-amount">€ 1,250.00</p>
          <dl class="mock-list">
            <div><dt>Invoice</dt><dd>INV-2026-0142</dd></div>
            <div><dt>To</dt><dd>DIRACO</dd></div>
            <div><dt>Receipt to</dt><dd>you@company.com</dd></div>
          </dl>
          <span class="mock-btn">Confirm payment</span>
        </div>
      </div>
      <div class="how-col">
        <span class="how-num">3</span>
        <h3>Keep your receipt</h3>
        <p>You get a receipt number straight away. Print it, or find it again under <a href="/payments">My payments <span aria-hidden="true">›</span></a></p>
        <div class="how-demo" aria-hidden="true">
          <div class="mock-receipt">
            <span class="mock-check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg></span>
            <p class="mock-kicker">Receipt number</p>
            <b>DP-7D2E311DAE</b>
            <p class="mock-amount small">€ 1,250.00</p>
            <span class="mock-tag">Paid to DIRACO</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</div>

<style>
  .split-hero .actions {
    margin-top: 2rem;
  }

  .btn--big {
    min-height: 3.25rem;
    padding: 0.875rem 1.75rem;
    font-size: 1.0625rem;
  }

  /* ---------- app screenshot ---------- */
  .app-shot {
    position: relative;
    display: grid;
    place-items: end center;
    height: 34rem;
    padding-top: 2.5rem;
    border-radius: var(--radius-xl);
    background: #ffffff;
    border: 1px solid var(--ad-border);
    overflow: hidden;
  }

  .phone {
    width: 18.5rem;
    height: 100%;
    padding: 0 0.5rem;
    overflow: hidden;
  }
















  .float-card {
    position: absolute;
    left: 50%;
    bottom: 3rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 1.125rem;
    border-radius: 999px;
    background: #ffffff;
    border: 1px solid var(--ad-border);
    font-size: 0.875rem;
    font-weight: 500;
    white-space: nowrap;
    transform: translateX(-50%);
  }

  .float-card .dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: #1f9d55;
  }

  /* ---------- small previews in "How paying works" ---------- */
  .mock-field {
    display: grid;
    gap: 0.25rem;
    margin-bottom: 0.75rem;
    font-size: 0.75rem;
    color: var(--ad-muted);
  }

  .mock-field b {
    padding: 0.5rem 0.75rem;
    border-radius: 10px;
    background: var(--ad-fill);
    font-weight: 500;
    font-size: 0.875rem;
    color: var(--ad-ink);
  }

  .mock-chips {
    display: flex;
    gap: 0.375rem;
    margin-bottom: 0.75rem;
  }

  .mock-chips i {
    padding: 0.25rem 0.75rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-style: normal;
    font-family: var(--ad-heading-font);
    font-weight: 600;
    font-size: 0.75rem;
    color: var(--ad-ink);
  }

  .mock-chips i.on {
    background: var(--ad-ink);
    color: #ffffff;
  }

  .mock-kicker {
    margin: 0;
    font-size: 0.625rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ad-muted);
  }

  .mock-amount {
    margin: 0.125rem 0 0.75rem;
    font-family: var(--ad-heading-font);
    font-weight: 800;
    font-size: 1.75rem;
    letter-spacing: -0.02em;
    color: var(--ad-ink);
  }

  .mock-amount.small {
    font-size: 1.375rem;
    margin-bottom: 0.5rem;
  }

  .mock-list {
    margin: 0 0 1rem;
    font-size: 0.8125rem;
  }

  .mock-list div {
    display: flex;
    justify-content: space-between;
    padding: 0.5rem 0;
    border-bottom: 1px dashed var(--ad-line);
  }

  .mock-list dt {
    color: var(--ad-muted);
  }

  .mock-list dd {
    margin: 0;
    color: var(--ad-ink);
    font-weight: 500;
  }

  .mock-btn {
    display: inline-flex;
    padding: 0.5rem 1rem;
    border-radius: 12px;
    background: var(--ad-ink);
    color: #ffffff;
    font-family: var(--ad-heading-font);
    font-weight: 600;
    font-size: 0.8125rem;
  }

  .mock-receipt {
    display: grid;
    justify-items: start;
    gap: 0.25rem;
    padding: 1.25rem;
    border: 1px solid var(--ad-card-line);
    border-radius: 16px;
    background: #ffffff;
  }

  .mock-receipt b {
    font-family: var(--ad-heading-font);
    font-weight: 600;
    color: var(--ad-ink);
  }

  .mock-check {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    margin-bottom: 0.5rem;
    border-radius: 50%;
    background: var(--ad-ink);
    color: #ffffff;
  }

  .mock-check svg {
    width: 1.125rem;
    height: 1.125rem;
  }

  .mock-tag {
    padding: 0.125rem 0.625rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-size: 0.75rem;
    color: var(--ad-muted);
  }

  @media (max-width: 900px) {
    .app-shot {
      order: -1;
      height: 28rem;
    }
  }

  @media (max-width: 640px) {
    .app-shot {
      height: 24rem;
      margin-inline: calc(-1 * var(--gutter));
      border-radius: 0;
    }

    .float-card {
      bottom: 1.25rem;
      font-size: 0.8125rem;
    }

    .split-hero .actions .btn {
      width: 100%;
    }
  }
</style>
