<script lang="ts">
  import Seo from '$lib/components/Seo.svelte';
  import { href, lang, t } from '$lib/i18n/stores';
  import { formatPrice, placeName } from '$lib/types';

  export let data;
  let items = data.items;

  async function remove(propertyId: string) {
    const before = items;
    items = items.filter((p) => p.id !== propertyId);
    const res = await fetch('/api/homenet/favorites', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ propertyId })
    }).catch(() => null);
    if (!res?.ok) items = before;
  }
</script>

<Seo title={$t('Saved Properties | HomeNet (homenet.ae)')} hidden />

<div class="hn-container wl-page">
  <a class="wl-back" href={$href('/')}>{$t('← Back to HomeNet')}</a>
  <p class="ad-kicker">{$t('Wishlist · homenet.ae')}</p>
  <h1>{$t('Saved properties')}</h1>

  {#if !data.member}
    <div class="wl-empty">
      <p>{$t('Sign in to save homes and find them back on every device.')}</p>
      <a class="ad-btn" href={$href('/login?next=/wishlist')}>{$t('Sign in')}</a>
    </div>
  {:else if items.length === 0}
    <div class="wl-empty">
      <p>{$t('Your wishlist is empty. Save properties while browsing to compare them here.')}</p>
      <a class="ad-btn" href={$href('/')}>{$t('Explore listings')}</a>
    </div>
  {:else}
    <div class="wl-grid">
      {#each items as p (p.id)}
        <div class="ad-card wl-card">
          <a href={$href(`/properties/${p.slug}`)}>
            <img src={p.images[0] || '/homenet/art/villa-palm.svg'} alt={p.title} />
          </a>
          <div class="wl-body">
            <strong>{formatPrice(p, $lang)}</strong>
            <a href={$href(`/properties/${p.slug}`)}><h3>{p.title}</h3></a>
            <p>{placeName(p, $lang)}</p>
            <button type="button" class="ad-btn ad-btn--outline" on:click={() => remove(p.id)}>{$t('Remove')}</button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .wl-page {
    padding-top: 2rem;
    padding-bottom: 3rem;
  }

  .wl-back {
    display: inline-block;
    font-size: 0.88rem;
    color: var(--ad-muted);
    margin-bottom: 1rem;
  }

  .wl-page h1 {
    margin: 0.35rem 0 1.5rem;
    font-size: clamp(1.8rem, 3.2vw, 2.4rem);
  }

  .wl-empty {
    background: var(--ad-band);
    padding: 2.25rem;
    border-radius: var(--radius-xl);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }

  .wl-empty p {
    margin: 0;
    color: var(--ad-muted);
  }

  .wl-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.25rem;
  }

  .wl-card {
    overflow: hidden;
  }

  .wl-card img {
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
  }

  .wl-body {
    padding: 1rem 1.15rem 1.2rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .wl-body h3 {
    font-size: 1rem;
  }

  .wl-body p {
    margin: 0 0 0.5rem;
    font-size: 0.85rem;
    color: var(--ad-muted);
  }

  @media (max-width: 820px) {
    .wl-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
