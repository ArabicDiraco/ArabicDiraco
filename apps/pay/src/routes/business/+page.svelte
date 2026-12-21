<script lang="ts">
  import AppShot from '$lib/components/app/AppShot.svelte';
  import ScreenFeature from '$lib/components/app/ScreenFeature.svelte';
  import ScreenRow from '$lib/components/app/ScreenRow.svelte';

  /**
   * Business: what Diraco Pay does for companies (the business dashboard: Get paid, Online payments, Sales,
   * Payouts, Cards, Team), shown with real screens of the Diro app.
   */
  const steps = [
    { screen: 'receive-money', label: '1. Share a link or QR code', text: 'Make a payment link for an amount, or let customers fill it in. Show the QR code at the counter.' },
    { screen: 'pay-a-link', label: '2. Your customer pays', text: 'They scan or open the link and pay by card, crypto, or online methods such as iDEAL, Wero and Apple Pay.' },
    { screen: 'activity', label: '3. Money in your account', text: 'Every payment lands in your account and in Sales, with its own receipt.' },
    { screen: 'transaction', label: '4. A receipt for each payment', text: 'Details, reference and a PDF receipt for your bookkeeping.' }
  ] as const;
</script>

<svelte:head>
  <title>Business — Diraco Pay</title>
  <meta name="description" content="Diraco Pay for business: get paid with payment links and QR codes, pay suppliers at home and abroad, and give your team cards." />
</svelte:head>

<div class="frame">
  <section class="split-hero">
    <div>
      <p class="kicker">Business</p>
      <h1>Get paid, pay out, run your team.</h1>
      <p class="lead">A business account for companies in the UAE and abroad. Customers pay you with a link or QR code; you pay suppliers and give your team cards.</p>
      <ul class="checks">
        <li>Payment links and QR codes</li>
        <li>Card, crypto, iDEAL, Wero, Bancontact, Apple Pay and Google Pay</li>
        <li>Cards and roles for your team</li>
      </ul>
      <div class="actions">
        <a href="/dashboard/business" class="btn btn--big">Open a business account</a>
        <a href="#how" class="btn btn--secondary btn--big">How getting paid works</a>
      </div>
    </div>
    <AppShot screen="receive-money" alt="The Diraco Pay app on the Receive money screen: a pay link with its QR code" label="Your pay link, as a link or QR code" eager />
  </section>

  <div id="how">
    <ScreenRow title="How getting paid works" text="From link to receipt in four steps. You see every payment under Sales in your business dashboard." items={[...steps]} />
  </div>

  <ScreenFeature
    screen="send-abroad"
    kicker="Payouts"
    title="Pay suppliers, here and abroad."
    text="Save your suppliers as beneficiaries and pay them in their own currency. You see the rate, the fee and the arrival date before you send."
    points={['Beneficiaries in the UAE and abroad', 'EUR, USD and GBP accounts with their own IBAN', 'Fee and arrival time shown up front']}
    href="/dashboard/send"
    linkLabel="Payouts"
  />

  <ScreenFeature
    screen="virtual-card"
    kicker="Cards"
    title="A card for every person and every subscription."
    text="Give your team cards with their own monthly limit, and make a separate virtual card for each shop or subscription. Freeze or delete one without touching the others."
    points={['Monthly limit per card', 'Single-use cards for one-off buys', 'Freeze any card in a tap']}
    href="/dashboard/card"
    linkLabel="Cards"
    reverse
  />

  <ScreenFeature
    screen="direct-debits"
    kicker="Recurring costs"
    title="Rent, utilities and subscriptions, under control."
    text="See every company that may collect from your account, and when. Schedule repeating payments such as rent, and block new direct debits when you want."
    points={['Direct debits with the next collection date', 'Scheduled and repeating payments', 'Block new direct debits']}
  />

  <ScreenFeature
    screen="security"
    kicker="Team and safety"
    title="Everyone the access they need."
    text="Add people to your business account and choose what each may do. Sign-in goes through your DIRACO account, with Face ID on the phone and a full login history."
    points={['Roles per team member', 'Trusted devices and login history', 'Business checked (KYB) before money moves']}
    href="/dashboard/team"
    linkLabel="Team"
    reverse
  />

  <section class="cta">
    <h2>Open your business account.</h2>
    <p>Sign in with your DIRACO account, add your company, and start with payment links.</p>
    <div class="actions">
      <a href="/dashboard/business" class="btn btn--big">Open a business account</a>
      <a href="/personal" class="btn btn--secondary btn--big">Diraco Pay for Personal</a>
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

  .cta {
    padding: 4.5rem var(--gutter);
    text-align: center;
  }

  .cta h2 {
    margin: 0;
    font-size: clamp(1.875rem, 3.4vw, 2.5rem);
    letter-spacing: -0.03em;
  }

  .cta p {
    margin: 0.75rem 0 0;
    color: var(--ad-muted);
  }

  .cta .actions {
    justify-content: center;
    margin-top: 2rem;
  }
</style>
