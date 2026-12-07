<script lang="ts">
  import Blocks from '$lib/components/Blocks.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import HeroSearch from '$lib/components/HeroSearch.svelte';
  import type { PageData } from './$types';

  export let data: PageData;

  $: page = data.page;
  $: hero = page.sections.find((b) => b.type === 'hero');
  $: businesses = Object.entries(data.collections).find(([key]) => key.startsWith('divisions:'))?.[1] ?? [];
  $: heroImage = hero?.imageUrl || page.heroImageUrl || '';
</script>

<Seo site={data.site} title={page.seoTitle || data.site.defaultSeoTitle} description={page.seoDescription || page.summary} image={page.ogImageUrl} />

<section class="ad-band hero" aria-labelledby="hero-title">
  <div class="hero-media" class:photo={!!heroImage} aria-hidden="true">
    <img src={heroImage || '/brand/diraco-globe-1280.png'} alt="" />
  </div>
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
      <HeroSearch {businesses} />
    </div>
  </div>
</section>

<div class="ad-main">
  <Blocks site={data.site} sections={page.sections} collections={data.collections} />
</div>

<style>
  /* Home header: text on the left, a large image on the right that fades into the band behind the text */
  .hero {
    position: relative;
    overflow: hidden;
  }

  .hero-inner {
    position: relative;
    z-index: 1;
    min-height: 30rem;
    display: flex;
    align-items: center;
    padding-top: 4rem;
    padding-bottom: 4rem;
  }

  .hero-text {
    max-width: 36rem;
  }

  .hero-title {
    font-weight: 800;
    font-size: clamp(2.25rem, 4.6vw, 3.5rem);
    line-height: 1.08;
    letter-spacing: -0.015em;
  }

  .hero-summary {
    max-width: 32rem;
    margin-top: 1.25rem;
    font-size: 1.125rem;
    line-height: 1.65;
    color: var(--ad-muted);
  }

  .hero-media {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 56%;
    -webkit-mask-image: linear-gradient(to right, transparent 0%, #000 38%);
    mask-image: linear-gradient(to right, transparent 0%, #000 38%);
    animation: hero-in 0.9s ease both;
  }

  .hero-media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center;
  }

  /* A photo fades in over a shorter distance, so the people in it stay clear */
  .hero-media.photo {
    -webkit-mask-image: linear-gradient(to right, transparent 0%, #000 28%);
    mask-image: linear-gradient(to right, transparent 0%, #000 28%);
  }

  .hero-media.photo img {
    object-position: 65% center;
  }

  /* The brand globe (no photo set in the CMS) fills the area the same way a photo would */
  .hero-media:not(.photo) img {
    object-position: center 40%;
  }

  @keyframes hero-in {
    from {
      opacity: 0;
    }
  }

  @media (max-width: 760px) {
    .hero {
      display: flex;
      flex-direction: column;
    }

    .hero-inner {
      min-height: 0;
      padding-top: 2rem;
      padding-bottom: 1.5rem;
    }

    .hero-media {
      position: relative;
      order: 1;
      width: 100%;
      height: 15rem;
      -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 30%);
      mask-image: linear-gradient(to bottom, transparent 0%, #000 30%);
    }

    .hero-media:not(.photo) img {
      object-position: center 30%;
    }

    .hero-media.photo {
      height: 17rem;
      -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 22%);
      mask-image: linear-gradient(to bottom, transparent 0%, #000 22%);
    }

    .hero-media.photo img {
      object-position: center 30%;
    }

    .hero-inner :global(.ad-actions) {
      flex-direction: column;
      align-items: stretch;
      text-align: center;
    }
  }
</style>
