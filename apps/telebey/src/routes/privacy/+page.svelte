<script lang="ts">
  import Seller from '$lib/components/Seller.svelte';
  import { date, l, t, tx } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;

  const kept = [
    { title: tx('Your account'), text: tx('Your email address from AUTHENTIC, and the name, phone number and language you fill in under Settings. That’s how we know whose line is whose, and how we write to you.') },
    { title: tx('Your orders'), text: tx('What you bought, what you paid, and the name, address and phone number for delivery.') },
    { title: tx('Your lines'), text: tx('The SIM number, the plan, how much data you used per day and in which country, and the last network. Our SIM supplier tells us this. We don’t see which sites you visit or what you send.') },
    { title: tx('What you write'), text: tx('Your messages to support, and what you post in Community. Community is public: anyone can read your posts and your username.') },
    { title: tx('The waiting list'), text: tx('Your email address and country, until we have written to you.') }
  ];
  const shared = [
    tx('AUTHENTIC, to sign you in.'),
    tx('Stripe, when you pay by card. We never see your full card number.'),
    tx('Our SIM supplier. It gets the SIM number and the order number, not your name.'),
    tx('The delivery company. It gets your name, address and phone number.'),
    tx('The companies that run our server and send our email.')
  ];
  $: seller = data.company.name || 'Telebey';
</script>

<svelte:head>
  <title>{$t('Privacy Policy | Telebey')}</title>
  <meta name="description" content={$t('What Telebey knows about you, why, who else gets it and how to have it deleted.')} />
</svelte:head>
<section class="page-head">
  <div class="tb-container">
    <h1>{$t('Privacy')}</h1>
    <p>{$t('What we know about you, why, and how to have it deleted. {seller} is responsible for it.', { seller })}</p>
  </div>
</section>
<div class="tb-container section">
<article class="prose">
  <section>
    <h2>{$t('What we keep, and why')}</h2>
    <dl>{#each kept as k (k.title)}<div><dt>{$t(k.title)}</dt><dd>{$t(k.text)}</dd></div>{/each}</dl>
  </section>
  <section>
    <h2>{$t('When you visit')}</h2>
    <p>{$t('We look up the country of your internet address, because we don’t sell everywhere. If our host can’t tell us, the service ipwho.is looks it up. We don’t save the address with your account.')}</p>
    <p>{$t('There are no adverts and nothing follows you around.')} <a href={$l('/cookies')}>{$t('See our cookies')}</a></p>
  </section>
  <section>
    <h2>{$t('Who else gets it')}</h2>
    <ul>{#each shared as s}<li>{$t(s)}</li>{/each}</ul>
    <p>{$t('Each gets only what it needs for its work. We don’t sell your data.')}</p>
  </section>
  <section>
    <h2>{$t('How long we keep it')}</h2>
    <p>{$t('Until you ask us to delete your account. After that we only keep your orders, without your name, because our books have to stay complete.')}</p>
  </section>
  <section id="delete">
    <h2>{$t('Delete your account')}</h2>
    <p>{$t('You can ask us to delete your account in the Telebey app, under Account, or by writing to support while signed in. We do it within 30 days. Your lines stop working, and your name, email address, phone number, delivery addresses, messages and posts are deleted. Orders stay in our books without your name. Your AUTHENTIC account is separate and stays.')}</p>
  </section>
  <section>
    <h2>{$t('Your rights')}</h2>
    <p>{$t('Ask support what we have about you, to correct it, or for a copy. You can also complain to the privacy authority in your country.')}</p>
  </section>
  <section>
    <h2>{$t('How we protect it')}</h2>
    <p>{$t('What goes between you and this site is encrypted. Only our administrators can open customer data, and the changes they make are logged.')}</p>
  </section>
  <section>
    <h2>{$t('Reach us')}</h2>
    <Seller />
  </section>
  <p class="fine">{$t('Last changed on {date}', { date: $date('2026-12-23') })}</p>
</article>
</div>

<style>
  dl { display: grid; gap: 1.1rem; margin: 0; }
  dt { font-weight: 700; color: var(--ink); }
  dd { margin: 0.15rem 0 0; }
  ul + p { margin-top: 0.75rem; }
</style>
