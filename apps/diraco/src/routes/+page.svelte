<script lang="ts">
  import Blocks from '$lib/components/Blocks.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import type { PageData } from './$types';

  export let data: PageData;

  $: page = data.page;
  $: hero = page.sections.find((b) => b.type === 'hero');
</script>

<Seo site={data.site} title={page.seoTitle || data.site.defaultSeoTitle} description={page.seoDescription || page.summary} image={page.ogImageUrl} />

<section class="ad-band hero" aria-labelledby="hero-title">
  <div class="ad-band-inner hero-inner">
    <div class="hero-text">
      {#if page.kicker}<p class="ad-kicker">{page.kicker}</p>{/if}
      <h1 id="hero-title" class="hero-title">{page.title}</h1>
      {#if page.summary}<p class="hero-summary">{page.summary}</p>{/if}
      {#if hero && ((hero.buttonLabel && hero.buttonHref) || (hero.linkLabel && hero.linkHref))}
        <div class="ad-actions">
          {#if hero.buttonLabel && hero.buttonHref}<a class="ad-btn" href={hero.buttonHref}>{hero.buttonLabel}</a>{/if}
          {#if hero.linkLabel && hero.linkHref}<a class="ad-link" href={hero.linkHref}>{hero.linkLabel}</a>{/if}
        </div>
      {/if}
    </div>
    <div class="hero-art" aria-hidden="true">
      <img src={hero?.imageUrl || page.heroImageUrl || '/brand/diraco-globe-640.png'} alt="" class:photo={!!(hero?.imageUrl || page.heroImageUrl)} />
    </div>
  </div>
</section>

<div class="ad-main">
  <Blocks site={data.site} sections={page.sections} collections={data.collections} />
</div>

<style>
  .hero-inner {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    align-items: center;
    gap: 2.5rem;
    padding-top: 3.5rem;
    padding-bottom: 3.5rem;
  }

  .hero-title {
    max-width: 38rem;
    font-weight: 800;
    font-size: clamp(2rem, 4.2vw, 2.875rem);
    line-height: 1.12;
    letter-spacing: -0.01em;
  }

  .hero-summary {
    max-width: 34rem;
    margin-top: 1.125rem;
    font-size: 1.0625rem;
    line-height: 1.65;
    color: var(--ad-muted);
  }

  .hero-art {
    display: flex;
    justify-content: center;
  }

  .hero-art img {
    width: min(100%, 20rem);
    border-radius: 12px;
    animation: hero-in 0.9s ease both;
  }

  .hero-art img.photo {
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border-radius: 12px;
  }

  @keyframes hero-in {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.98);
    }
  }

  @media (max-width: 760px) {
    .hero-inner {
      grid-template-columns: 1fr;
      gap: 1.5rem;
      padding-top: 2rem;
      padding-bottom: 2rem;
    }

    .hero-art {
      order: -1;
      justify-content: flex-start;
    }

    .hero-art img:not(.photo) {
      width: 5.5rem;
    }

    .hero-inner :global(.ad-actions) {
      flex-direction: column;
      align-items: stretch;
      text-align: center;
    }
  }
</style>
