<script lang="ts">
  import AppShot from '$lib/components/app/AppShot.svelte';
  import ScreenFeature from '$lib/components/app/ScreenFeature.svelte';
  import ScreenRow from '$lib/components/app/ScreenRow.svelte';

  /** Personal: what the Diraco Pay app does for people, shown with real screens of the Diro app. */
  const everyday = [
    { screen: 'payments', label: 'Payments', text: 'Send to a contact, receive with your pay link, or pay a link by scanning its QR code.' },
    { screen: 'cards', label: 'Cards', text: 'A digital card straight away and a physical card. Lock either one with a tap.' },
    { screen: 'spending', label: 'Spending', text: 'What you spent this month, per category, compared with the month before.' },
    { screen: 'requests', label: 'Requests', text: 'Ask a friend to pay you back. They pay on the Diro page, no account needed.' }
  ] as const;

  const help = [
    { screen: 'help', label: 'Help and support', text: 'Report fraud, open a live chat or a ticket, and read the frequent questions.' },
    { screen: 'live-chat', label: 'Live chat', text: 'Ask anything in the app. Your conversation stays in one place.' },
    { screen: 'report-fraud', label: 'Report fraud', text: 'Freeze all cards and sign out other devices first, then tell us what happened.' },
    { screen: 'notifications', label: 'Notifications', text: 'Money in, money out, card and security messages, and payment reminders.' }
  ] as const;
</script>

<svelte:head>
  <title>Personal — Diraco Pay</title>
  <meta name="description" content="Diraco Pay for people: accounts in dirham, euro, dollar and pound, cards, payments, exchange and transfers abroad, in one app." />
</svelte:head>

<div class="frame">
  <section class="split-hero">
    <div>
      <p class="kicker">Personal</p>
      <h1>Your money, in one app</h1>
      <p class="lead">Diraco Pay gives you an account, a card and every way to pay and get paid, on your phone. Open it in a few minutes.</p>
      <ul class="checks">
        <li>Accounts in AED, EUR, USD and GBP</li>
        <li>A digital card at once, a physical card by post</li>
        <li>Pay a link, send to contacts, send abroad</li>
      </ul>
      <div class="actions">
        <a href="/app" class="btn btn--big">Get the App</a>
        <a href="/dashboard" class="btn btn--secondary btn--big">Open your account</a>
      </div>
    </div>
    <AppShot screen="home" alt="The Diraco Pay app on the Home screen: balance, quick actions and savings accounts" label="Good morning, your balance at a glance" eager />
  </section>

  <ScreenRow title="Every day, in the app" text="Payments, cards, spending and requests each have their own screen, one tap from Home." items={[...everyday]} />

  <ScreenFeature
    screen="your-accounts"
    kicker="Accounts"
    title="Hold four currencies, see one total."
    text="Your Diro current account is in dirham. Add a euro, dollar or pound account with its own IBAN, and see everything together in dirham at today's rate."
    points={['Own IBAN per currency', 'No monthly fee', 'Exchange between your accounts']}
  />

  <ScreenFeature
    screen="send-abroad"
    kicker="Send abroad"
    title="Know what arrives, before you send."
    text="Choose a saved beneficiary, enter the amount they receive, and see the rate, the fee, what you pay and when it arrives."
    points={['Beneficiaries abroad and in the UAE', 'Fee and arrival time shown up front', 'Scheduled and repeating payments']}
    reverse
  />

  <ScreenFeature
    picture={{ src: '/app/design-your-card.webp', width: 1120, height: 960 }}
    kicker="Cards"
    title="A card you designed yourself."
    text="Choose a pattern, colours and a finish, add a sticker, and turn your card round in 3D before you order it. A virtual card can get a new look whenever you like."
    points={['Twelve designs, or your own colours', 'Satin, glossy or metal', 'Save it as a picture or a video']}
    href="/dashboard/card/design"
    linkLabel="Design your card"
  />

  <ScreenFeature
    screen="card-settings"
    kicker="Cards"
    title="Your card, your rules."
    text="Freeze your card, choose where it works (online, abroad, contactless, at ATMs), change your PIN and set limits. Make a virtual card for each shop or subscription."
    points={['Freeze and unfreeze any time', 'Virtual cards with their own limit', 'Card details only after Face ID']}
    reverse
  />

  <ScreenFeature
    screen="security"
    kicker="Safety"
    title="Safe by default."
    text="Diro locks with Face ID, asks again for sensitive steps, and shows every device and sign-in. Identity verification follows UAE rules, step by step."
    points={['Face ID lock and confirmation', 'Trusted devices and login history', 'Identity verification in four steps']}
  />

  <ScreenRow title="Help when you need it" text="Support is in the app, day and night, with a direct way to report fraud." items={[...help]} />

  <section class="cta">
    <h2>Get Diraco Pay on your phone.</h2>
    <p>Install the app on your home screen, then open your account.</p>
    <div class="actions">
      <a href="/app" class="btn btn--big">Get the App</a>
      <a href="/business" class="btn btn--secondary btn--big">Diraco Pay for Business</a>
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
