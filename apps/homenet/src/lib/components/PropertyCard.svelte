<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { reveal } from '$lib/actions/reveal';
  import Icon from '$lib/components/Icon.svelte';
  import { count, href, lang, t } from '$lib/i18n/stores';
  import { formatPrice, placeName, type HomeNetProperty } from '$lib/types';

  export let property: HomeNetProperty;
  export let saved = false;
  export let showCategory = false;
  export let showPriceNote = false;
  /** Set to false where the page has no saved state. */
  export let showHeart = true;

  const dispatch = createEventDispatcher<{ toggle: void }>();
  let image: HTMLImageElement;

  $: sqm = Math.round(property.areaSqft * 0.092903);

  /** The clicked photo grows into the photo on the property page. */
  function pickPhoto() {
    document.querySelectorAll<HTMLElement>('.hn-photo').forEach((el) => (el.style.viewTransitionName = 'none'));
    image.style.viewTransitionName = 'hn-photo';
  }
</script>

<article class="pc-card" use:reveal>
  <a href={$href(`/properties/${property.slug}`)} class="pc-media" on:click={pickPhoto}>
    <img bind:this={image} src={property.images[0] || '/homenet/art/villa-palm.svg'} alt={property.title} loading="lazy" />
    <span class="pc-tags">
      <span class="pc-tag">{$t(property.purpose === 'rent' ? 'For rent' : 'For sale')}</span>
      {#if property.example}<span class="pc-example">{$t('Example')}</span>{/if}
      {#if showCategory}<span class="pc-cat">{$t(property.category)}</span>{/if}
    </span>
  </a>
  {#if showHeart}
    <button
      type="button"
      class="pc-heart"
      class:saved
      aria-label={$t(saved ? 'Remove from wishlist' : 'Save to wishlist')}
      on:click={() => dispatch('toggle')}
    >
      <Icon name="heart" solid={saved} />
    </button>
  {/if}
  <div class="pc-info">
    <a href={$href(`/properties/${property.slug}`)} class="pc-title" on:click={pickPhoto}>{property.title}</a>
    <p class="pc-loc">{placeName(property, $lang)}</p>
    <p class="pc-price">
      {formatPrice(property, $lang)}
      {#if showPriceNote && property.purpose === 'buy'}<span class="pc-kk">{$t('asking price')}</span>{/if}
    </p>
    <p class="pc-specs">
      <span>{$t('{sqm} m² ({sqft} sq ft)', { sqm, sqft: property.areaSqft.toLocaleString('en-US') })}</span>
      {#if property.bedrooms > 0}<span>· {$count('bed', property.bedrooms)}</span>{/if}
      <span>· {$count('bath', property.bathrooms)}</span>
    </p>
    {#if property.agent}
      <a href={$href(`/agents/${property.agent.id}`)} class="pc-agent">{property.agent.agency || property.agent.name}</a>
    {:else if property.ownerId}
      <a href={$href(`/sellers/${property.ownerId}`)} class="pc-agent">{$t('Private seller')}</a>
    {/if}
  </div>
</article>

<style>
  .pc-card {
    position: relative;
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: var(--hn-radius);
    overflow: hidden;
    box-shadow: var(--shadow-md);
    display: flex;
    flex-direction: column;
    transition: box-shadow 220ms ease, transform 220ms ease;
  }

  .pc-card:hover {
    box-shadow: var(--shadow-lg);
    transform: translateY(-4px);
  }

  .pc-media {
    position: relative;
    aspect-ratio: 16 / 10;
    background: var(--ad-fill);
    overflow: hidden;
  }

  .pc-media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 600ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .pc-card:hover .pc-media img {
    transform: scale(1.06);
  }

  .pc-tags {
    position: absolute;
    top: 10px;
    inset-inline-start: 10px;
    display: flex;
    gap: 6px;
  }

  .pc-tag,
  .pc-example,
  .pc-cat {
    padding: 0.25rem 0.65rem;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: capitalize;
  }

  .pc-tag {
    background: rgba(18, 20, 23, 0.84);
    color: #ffffff;
  }

  .pc-example {
    background: #ffe3ae;
    color: #14213a;
  }

  .pc-cat {
    background: rgba(255, 255, 255, 0.92);
    color: var(--ad-ink);
  }

  .pc-heart {
    position: absolute;
    top: 10px;
    inset-inline-end: 10px;
    width: 34px;
    height: 34px;
    border: none;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.94);
    color: #121417;
    font-size: 1.05rem;
    display: grid;
    place-items: center;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  }

  .pc-heart.saved {
    color: #e11d48;
  }

  .pc-info {
    padding: 1rem 1.1rem 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
  }

  .pc-title {
    font-family: var(--font-display);
    font-size: 1rem;
    font-weight: 600;
    color: var(--hn-action);
    line-height: 1.3;
  }

  .pc-title:hover {
    text-decoration: underline;
  }

  .pc-loc {
    margin: 0;
    font-size: 0.84rem;
    color: var(--ad-muted);
  }

  .pc-price {
    margin: 0.25rem 0 0;
    font-family: var(--font-display);
    font-size: 1.12rem;
    font-weight: 600;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .pc-kk {
    font-family: var(--font-sans);
    font-size: 0.78rem;
    font-weight: 400;
    color: var(--ad-muted);
  }

  .pc-specs {
    margin: 0.25rem 0 0;
    font-size: 0.8rem;
    color: var(--ad-muted);
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    font-variant-numeric: tabular-nums;
  }

  .pc-agent {
    margin-top: 0.55rem;
    padding-top: 0.55rem;
    border-top: 1px dashed var(--ad-line);
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--hn-action);
  }

  .pc-agent:hover {
    text-decoration: underline;
  }

  @media (prefers-reduced-motion: no-preference) {
    .pc-heart {
      transition: transform 160ms ease;
    }

    .pc-heart:hover {
      transform: scale(1.12);
    }

    .pc-heart.saved :global(svg) {
      animation: pc-pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1);
    }
  }

  @keyframes pc-pop {
    40% {
      transform: scale(1.45);
    }
    70% {
      transform: scale(0.88);
    }
  }
</style>
