<script lang="ts">
  import Seller from '$lib/components/Seller.svelte';
  import { l, t, tx } from '$lib/i18n';
  const legalDocs = [
    { title: tx('Privacy Policy'), description: tx('What we know about you, why, and how to have it deleted.'), href: '/privacy' },
    { title: tx('Terms of Use'), description: tx('What you agree on when you buy or use something here.'), href: '/terms' },
    { title: tx('Cookies Policy'), description: tx('The three cookies on this site and what each one does.'), href: '/cookies' },
    { title: tx('Open Source Licenses'), description: tx('Software and fonts by others that Telebey is built with.'), href: '/license' }
  ];

  const policies = [
    { title: tx('Acceptable Use Policy'), body: tx('Users may not use Telebey\'s network or platform for illegal activities, spam, fraud, or abuse. Violations may result in immediate account suspension and referral to law enforcement.') },
    { title: tx('Fair Use Policy'), body: tx('Data plans are subject to fair-use guidelines. Excessive use that degrades network quality for other users may result in temporary speed reduction during peak hours.') },
    { title: tx('Refunds and Cancelling'), body: tx('Unused plan data is non-refundable once activated. Plans stop by themselves when their days are over, so there is nothing to cancel. Hardware returns are accepted within 30 days of purchase in original condition.') },
    { title: tx('Copyright'), body: tx('Is something of yours on this site or in Community without your permission? Write to support with a link to it and proof that it’s yours, and we’ll take it down.') },
    { title: tx('Where We Sell'), body: tx('The rules for selling mobile service differ per country. That’s why you can only order from the countries where we are open.') }
  ];
</script>

<svelte:head><title>{$t('Policies | Telebey')}</title></svelte:head>

<section class="page-head">
  <div class="tb-container">
    <h1>{$t('Policies')}</h1>
    <p>{$t('Your rights, our rules, and what happens with your data.')}</p>
  </div>
</section>

<div class="tb-container section cols">
  <nav aria-label={$t('Legal documents')}>
    <h2>{$t('Documents')}</h2>
    {#each legalDocs as doc}
      <a href={$l(doc.href)}><strong>{$t(doc.title)}</strong><span>{$t(doc.description)}</span></a>
    {/each}
  </nav>
  <div class="prose">
    {#each policies as p}
      <section><h2>{$t(p.title)}</h2><p>{$t(p.body)}</p></section>
    {/each}
    <section><h2>{$t('Reach us')}</h2><Seller /></section>
  </div>
</div>

<style>
  .cols { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: clamp(2rem, 6vw, 5rem); align-items: start; }
  nav { display: grid; }
  nav h2 { font-size: 1.5rem; margin-bottom: 0.5rem; }
  nav a { display: grid; padding: 1rem 0; border-top: 1.5px solid var(--line); }
  nav strong { color: var(--deep); text-decoration: underline; text-underline-offset: 3px; }
  @media (max-width: 860px) { .cols { grid-template-columns: 1fr; } }
</style>
