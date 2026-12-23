<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';

  function formatPrice(p: { price: number; pricePeriod?: string }): string {
    const num = `AED ${Math.round(p.price).toLocaleString('en-US')}`;
    if (p.pricePeriod === 'month') return `${num} / mo`;
    if (p.pricePeriod === 'year') return `${num} / yr`;
    return num;
  }

  export let data;
  let items = data.items;

  async function remove(propertyId: string) {
    items = items.filter((p) => p.id !== propertyId);
    await fetch('/api/homenet/favorites', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ propertyId })
    }).catch(() => {});
  }
</script>

<SeoHead title="Saved homes | HomeNet" description="The homes you saved on HomeNet." noIndex />

<div class="wl-page">
  <a class="wl-back" href="/homenet">← Back to HomeNet</a>
  <h1>Saved homes</h1>

  {#if items.length === 0}
    <div class="wl-empty">
      <p>Your wishlist is empty. Save properties while browsing to compare them here.</p>
      <a class="ad-btn" href="/homenet">Explore listings</a>
    </div>
  {:else}
    <div class="wl-grid">
      {#each items as p (p.id)}
        <div class="ad-card wl-card">
          <a href="/homenet/{p.slug}">
            <img src={p.images[0] || '/homenet/images/house.jpg'} alt={p.title} />
          </a>
          <div class="wl-body">
            <strong>{formatPrice(p)}</strong>
            <a href="/homenet/{p.slug}"><h3>{p.title}</h3></a>
            <p>{p.neighborhood ? `${p.neighborhood}, ${p.city}` : p.city}</p>
            <button type="button" class="ad-btn ad-btn--outline" on:click={() => remove(p.id)}>Remove</button>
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
