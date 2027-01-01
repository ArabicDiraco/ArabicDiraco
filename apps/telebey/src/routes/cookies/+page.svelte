<script lang="ts">
  import { date, l, t, tx } from '$lib/i18n';

  const cookies = [
    { name: 'telebey_lang', what: tx('Remembers if you read in English or Arabic'), lasts: tx('1 year') },
    { name: 'diraco_authentic_session', what: tx('Keeps you signed in'), lasts: tx('30 days') },
    { name: 'telebey_authentic_pending', what: tx('Makes sure that the sign-in you approve is your own'), lasts: tx('3 minutes') }
  ];
</script>

<svelte:head>
  <title>{$t('Cookies | Telebey')}</title>
  <meta name="description" content={$t('The three cookies on this site and what each one does.')} />
</svelte:head>
<section class="page-head">
  <div class="tb-container">
    <h1>{$t('Cookies')}</h1>
    <p>{$t('We use three cookies. None are for adverts or tracking, so there is nothing to accept or refuse.')}</p>
  </div>
</section>
<div class="tb-container section">
<article class="prose">
  <section>
    <h2>{$t('What each one does')}</h2>
    <table>
      <thead><tr><th scope="col">{$t('Name')}</th><th scope="col">{$t('What it does')}</th><th scope="col">{$t('How long')}</th></tr></thead>
      <tbody>{#each cookies as c (c.name)}<tr><td><code>{c.name}</code></td><td>{$t(c.what)}</td><td>{$t(c.lasts)}</td></tr>{/each}</tbody>
    </table>
  </section>
  <section>
    <h2>{$t('Your cart')}</h2>
    <p>{$t('Your cart, and what you save before you sign in, stay in your own browser.')}</p>
  </section>
  <section>
    <h2>{$t('Pages of others')}</h2>
    <p>{$t('Paying by card happens on Stripe’s page and signing in on AUTHENTIC’s. Those pages have their own cookies.')}</p>
  </section>
  <section>
    <h2>{$t('Delete them')}</h2>
    <p>{$t('Do that in your browser’s settings, whenever you like. You’ll be signed out.')}</p>
    <p>{$t('A question?')} <a href={$l('/mail')}>{$t('Message support')}</a></p>
  </section>
  <p class="fine">{$t('Last changed on {date}', { date: $date('2026-12-23') })}</p>
</article>
</div>

<style>
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 0.75rem 1rem 0.75rem 0; border-bottom: 1.5px solid var(--line); text-align: start; vertical-align: top; }
  th { color: var(--ink); }
  code { overflow-wrap: anywhere; }
  @media (max-width: 600px) {
    thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    tr, td { display: block; }
    tr { padding: 0.9rem 0; border-bottom: 1.5px solid var(--line); }
    td { padding: 0 0 0.15rem; border: 0; }
  }
</style>
