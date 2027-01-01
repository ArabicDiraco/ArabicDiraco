<script lang="ts">
  import Seller from '$lib/components/Seller.svelte';
  import { date, l, t } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;
  $: seller = data.company.name || 'Telebey';
</script>

<svelte:head>
  <title>{$t('Terms of Use | Telebey')}</title>
  <meta name="description" content={$t('What you and Telebey agree on when you buy or use something here.')} />
</svelte:head>
<section class="page-head">
  <div class="tb-container">
    <h1>{$t('Terms of use')}</h1>
    <p>{$t('What you and {seller} agree on when you buy or use something here.', { seller })}</p>
  </div>
</section>
<div class="tb-container section">
<article class="prose">
  <section>
    <h2>{$t('1. Your account')}</h2>
    <p>{$t('You must be at least 18 years of age to create an account and purchase services. You are responsible for maintaining the security of your account and notifying us of any unauthorized activity.')}</p>
  </section>
  <section>
    <h2>{$t('2. Prices and paying')}</h2>
    <p>{$t('Prices are in US dollars. You pay the total you see in the cart. Your bank may add a fee for foreign currency.')}</p>
    <p>{$t('An order starts once it’s paid. Until then you can cancel it yourself under Orders.')}</p>
  </section>
  <section>
    <h2>{$t('3. Plans')}</h2>
    <p>{$t('A plan gives you the data and the days on the card, counted from when your line is switched on. It doesn’t renew by itself. Data that’s left when the days are over is gone.')}</p>
    <p>{$t('A plan works in its own countries.')} <a href={$l('/countries')}>{$t('See all countries')}</a></p>
  </section>
  <section>
    <h2>{$t('4. Your SIM')}</h2>
    <p>{$t('You need a phone that isn’t locked to another network, and for an eSIM one that takes an eSIM. Most eSIM codes work once, so don’t delete the eSIM while you need it. You can’t pass an eSIM on to somebody else.')}</p>
    <p>{$t('Lost your SIM? Block it right away under Lines and data. What is used before that counts as yours.')}</p>
  </section>
  <section>
    <h2>{$t('5. The network')}</h2>
    <p>{$t('Signal and speed depend on where you are, your phone and how busy it is. We can’t promise them everywhere. Mobile networks may slow traffic down to keep things working for everybody.')}</p>
  </section>
  <section>
    <h2>{$t('6. Delivery, returns and refunds')}</h2>
    <p>{$t('An eSIM shows in your account after you pay. SIM cards and products come by post.')}</p>
    <p>{$t('Unused plan data is non-refundable once activated. Hardware returns are accepted within 30 days of purchase in original condition.')}</p>
  </section>
  <section>
    <h2>{$t('7. Fair play')}</h2>
    <p>{$t('Users may not use Telebey\'s network or platform for illegal activities, spam, fraud, or abuse. Violations may result in immediate account suspension and referral to law enforcement.')}</p>
    <p>{$t('What you post in Community is public. We remove posts that break the law, insult people or advertise.')}</p>
  </section>
  <section>
    <h2>{$t('8. Your rights as a customer')}</h2>
    <p>{$t('Nothing here takes away the rights that the law in your country gives you.')}</p>
  </section>
  <section>
    <h2>{$t('9. Reach us')}</h2>
    <Seller />
  </section>
  <p class="fine">{$t('Last changed on {date}', { date: $date('2026-12-23') })}</p>
</article>
</div>
