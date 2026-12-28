<script lang="ts">
  import { onMount } from 'svelte';
  import SeoHead from '$components/common/SeoHead.svelte';
  import { savedNow, toggleSave } from '$lib/stores/deviceSaves';

  function formatPrice(p: { price: number; pricePeriod?: string }): string {
    const num = `AED ${Math.round(p.price).toLocaleString('en-US')}`;
    if (p.pricePeriod === 'month') return `${num} / mo`;
    if (p.pricePeriod === 'year') return `${num} / yr`;
    return num;
  }

  export let data;
  let items = data.items;
  // Without an account the saved homes are in this browser; the page asks what they look like today.
  let state: 'loading' | 'ready' | 'failed' = data.user ? 'ready' : 'loading';

  onMount(async () => {
    if (data.user) return;
    const ids = savedNow().filter((s) => s.kind === 'home').map((s) => s.id);
    if (ids.length) {
      try {
        const res = await fetch(`/api/homenet/favorites?ids=${encodeURIComponent(ids.join(','))}`);
        if (!res.ok) throw new Error(String(res.status));
        items = (await res.json()).homes;
      } catch {
        state = 'failed';
        return;
      }
    }
    state = 'ready';
  });

  async function remove(propertyId: string) {
    items = items.filter((p) => p.id !== propertyId);
    if (!data.user) {
      if (savedNow().some((s) => s.kind === 'home' && s.id === propertyId)) toggleSave({ kind: 'home', id: propertyId, title: '' });
      return;
    }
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

  {#if state === 'loading'}
    <p class="wl-note" role="status">Loading your saved homes…</p>
  {:else if state === 'failed'}
    <p class="ad-alert ad-alert--error" role="alert">Your saved homes could not be loaded right now. Please try again in a few minutes.</p>
  {:else if items.length === 0}
    <div class="wl-empty">
      <p>You haven't saved a home yet. Tap the heart on a home to keep it here.</p>
      <a class="ad-btn ad-btn--auto" href="/homenet">Go to HomeNet</a>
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
    {#if !data.user}<p class="wl-note">Your saved homes are kept in this browser only.</p>{/if}
  {/if}
</div>

<style>
  .wl-page {
    padding: 2rem var(--gutter) 3rem;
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

  .wl-note {
    margin: 1.25rem 0 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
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
