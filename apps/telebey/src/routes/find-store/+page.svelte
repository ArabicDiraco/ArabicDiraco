<script lang="ts">
  import { l, t } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;

  let query = '';

  $: q = query.trim().toLowerCase();
  $: filtered = data.stores.filter((s) => !q || `${s.name} ${s.address} ${s.city}`.toLowerCase().includes(q));

  const directions = (s: { name: string; address: string }) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name}, ${s.address}`)}`;
</script>

<svelte:head>
  <title>{$t('Find a store | Telebey')}</title>
  <meta name="description" content={$t('Telebey store addresses, opening hours and phone numbers.')} />
</svelte:head>

<section class="page-head">
  <div class="tb-container">
    <h1>{$t('Find a store')}</h1>
    <p>{$t('Get help with a SIM, compare plans or ask about internet at your address.')}</p>
    <label class="field">{$t('City, street or postcode')}
      <input class="input" type="search" bind:value={query} autocomplete="off" />
    </label>
  </div>
</section>

<section class="section">
  <div class="tb-container">
    {#if filtered.length > 0}
      <div class="stores">
        {#each filtered as s (s.id)}
          <article>
            <h2>{$t(s.name)}</h2>
            <address>{s.address}</address>
            <p>{$t('Open {hours}', { hours: s.hours })}</p>
            <div class="btn-row">
              <a class="btn btn--small" href={directions(s)} target="_blank" rel="noopener noreferrer">{$t('Directions')}</a>
              <a class="btn btn--soft btn--small" href="tel:{s.phone.replace(/[^\d+]/g, '')}">{$t('Call {phone}', { phone: s.phone })}</a>
            </div>
          </article>
        {/each}
      </div>
    {:else}
      <div class="message">
        <img src="/stickers/no-signal.svg" alt="" />
        <h2>{query ? $t('No store near “{query}”', { query }) : $t('No stores listed yet')}</h2>
        <p>{$t('Everything a store does, support can do by message.')}</p>
        <a class="btn" href={$l('/mail')}>{$t('Message support')}</a>
      </div>
    {/if}
  </div>
</section>

<style>
  .page-head .field { max-width: 26rem; margin-top: 1.75rem; }
  .stores { display: grid; }
  article { display: grid; grid-template-columns: 1.2fr 1.4fr 1fr auto; gap: 0.75rem 1.5rem; align-items: center; padding: 1.6rem 0; border-top: 1.5px solid var(--line); }
  article:first-child { border-top: 0; padding-top: 0; }
  article h2 { font-size: 1.4rem; }
  address { font-style: normal; }
  @media (max-width: 1080px) { article { grid-template-columns: 1fr; gap: 0.4rem; } .btn-row { margin-top: 0.6rem; } }
</style>
