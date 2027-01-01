<script lang="ts">
  import Report from '$lib/components/Report.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { href, lang, t } from '$lib/i18n/stores';
  import { formatPrice, placeName } from '$lib/types';

  export let data;
  $: agent = data.agent;
</script>

<Seo
  title={$t('{name} | HomeNet Advisor (homenet.ae)', { name: agent.name })}
  description={agent.bio}
  image={agent.avatarUrl}
  type="profile"
  hidden={agent.example}
/>

<div class="hn-container ag-page">
  <a class="ag-back" href={$href('/agents')}>{$t('← All verified advisors')}</a>

  <section class="ad-card ag-hero">
    <img src={agent.avatarUrl || '/icons/user.png'} alt={agent.name} />
    <div>
      <p class="ad-kicker">{agent.agency} · {agent.city}</p>
      <h1>{agent.name}</h1>
      {#if agent.example}<p class="ag-example">{$t('This is an example to show how HomeNet works. This advisor is not real.')}</p>{/if}
      <p class="ag-role">{agent.role}</p>
      {#if agent.licenceNo}<p class="ag-role">{$t('RERA licence {n}', { n: agent.licenceNo })}</p>{/if}
      {#if agent.bio}<p class="ag-bio">{agent.bio}</p>{/if}
      <div class="ag-contact">
        {#if agent.email}<a class="ad-btn" href="mailto:{agent.email}">{$t('Email advisor')}</a>{/if}
        {#if agent.phone}<a class="ad-btn ad-btn--outline" dir="ltr" href="tel:{agent.phone.replace(/[^+\d]/g, '')}">{agent.phone}</a>{/if}
      </div>
      {#if agent.profileId}<div class="ag-report"><Report about="member" id={agent.profileId} /></div>{/if}
    </div>
  </section>

  <section class="ag-listings">
    <h2>{$t('Active listings ({n})', { n: data.listings.length })}</h2>
    {#if data.listings.length === 0}
      <p class="ag-empty">{$t('No active properties currently assigned to this advisor.')}</p>
    {:else}
      <div class="ag-grid">
        {#each data.listings as p (p.id)}
          <a class="ad-card ag-card" href={$href(`/properties/${p.slug}`)}>
            <img src={p.images[0] || '/homenet/art/villa-palm.svg'} alt={p.title} />
            <div class="ag-card-body">
              <strong>{formatPrice(p, $lang)}</strong>
              <h3>{p.title}</h3>
              <p>{placeName(p, $lang)}</p>
            </div>
          </a>
        {/each}
      </div>
    {/if}
  </section>
</div>

<style>
  .ag-example {
    padding: 0.6rem 0.9rem;
    border-radius: 10px;
    background: #fff1d6;
    color: #14213a;
    font-size: 0.9rem;
  }

  .ag-page {
    padding-top: 2rem;
    padding-bottom: 3rem;
  }

  .ag-back {
    display: inline-block;
    font-size: 0.88rem;
    color: var(--ad-muted);
    margin-bottom: 1.25rem;
  }

  .ag-hero {
    padding: 1.75rem;
    display: flex;
    gap: 1.5rem;
    align-items: center;
    flex-wrap: wrap;
  }

  .ag-hero img {
    width: 108px;
    height: 108px;
    border-radius: 999px;
    object-fit: cover;
  }

  .ag-hero h1 {
    margin-top: 0.25rem;
    font-size: clamp(1.6rem, 3vw, 2.2rem);
  }

  .ag-role {
    margin: 0.25rem 0 0;
    color: var(--ad-text);
  }

  .ag-bio {
    margin: 0.65rem 0 0;
    color: var(--ad-muted);
    max-width: 60ch;
    line-height: 1.55;
  }

  .ag-contact {
    margin-top: 1rem;
    display: flex;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .ag-report {
    margin-top: 1rem;
  }

  .ag-listings {
    margin-top: 2.5rem;
  }

  .ag-listings h2 {
    font-size: 1.35rem;
    margin-bottom: 1.1rem;
  }

  .ag-empty {
    color: var(--ad-muted);
  }

  .ag-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.25rem;
  }

  .ag-card {
    overflow: hidden;
  }

  .ag-card img {
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
  }

  .ag-card-body {
    padding: 1rem 1.15rem 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .ag-card-body h3 {
    font-size: 1rem;
  }

  .ag-card-body p {
    margin: 0;
    font-size: 0.85rem;
    color: var(--ad-muted);
  }

  @media (max-width: 820px) {
    .ag-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
