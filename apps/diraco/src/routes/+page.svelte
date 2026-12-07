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
      <h1 id="hero-title" class="hero-title">{page.title}</h1>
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
    background: #fff;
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

  /* A photo fades smoothly into the white header behind the text, as in the reference */
  .hero-media.photo {
    width: 62%;
    -webkit-mask-image: linear-gradient(to right, transparent 0%, rgba(0, 0, 0, 0.15) 12%, rgba(0, 0, 0, 0.55) 26%, rgba(0, 0, 0, 0.9) 40%, #000 50%);
    mask-image: linear-gradient(to right, transparent 0%, rgba(0, 0, 0, 0.15) 12%, rgba(0, 0, 0, 0.55) 26%, rgba(0, 0, 0, 0.9) 40%, #000 50%);
  }

  .hero-media.photo img {
    object-position: 65% center;
  }

  /* Arabic (right to left): the text sits on the right, so the image moves to the left and fades the other way */
  :global([dir='rtl']) .hero-media {
    right: auto;
    left: 0;
    -webkit-mask-image: linear-gradient(to left, transparent 0%, #000 38%);
    mask-image: linear-gradient(to left, transparent 0%, #000 38%);
  }

  :global([dir='rtl']) .hero-media.photo {
    -webkit-mask-image: linear-gradient(to left, transparent 0%, rgba(0, 0, 0, 0.15) 12%, rgba(0, 0, 0, 0.55) 26%, rgba(0, 0, 0, 0.9) 40%, #000 50%);
    mask-image: linear-gradient(to left, transparent 0%, rgba(0, 0, 0, 0.15) 12%, rgba(0, 0, 0, 0.55) 26%, rgba(0, 0, 0, 0.9) 40%, #000 50%);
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

  /* Phones: no image in the main header, only the text and the search bar */
  @media (max-width: 760px) {
    .hero-media {
      display: none;
    }

    .hero-inner {
      min-height: 0;
      padding-top: 2rem;
      padding-bottom: 2rem;
    }
  }
</style>
