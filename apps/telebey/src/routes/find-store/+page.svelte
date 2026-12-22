<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  let query = '';
  let selectedId = data.stores[0]?.id ?? '';

  $: filtered = data.stores.filter((s) => {
    const q = query.trim().toLowerCase();
    return !q || `${s.name} ${s.address} ${s.city}`.toLowerCase().includes(q);
  });

  $: activeStore = filtered.find((s) => s.id === selectedId) ?? filtered[0] ?? data.stores[0];
</script>

<svelte:head>
  <title>Find a Store | Telebey</title>
</svelte:head>

<section class="store-hero">
  <div class="tb-container">
    <h1>Find a Store</h1>
    <p>Visit a Telebey store to compare mobile plans, set up an eSIM, or ask which home internet speed fits your address.</p>
    <div class="store-search">
      <input type="search" bind:value={query} placeholder="Enter city or zip code" aria-label="Search stores" />
    </div>
  </div>
</section>

<section class="store-body">
  <div class="tb-container store-grid">
    <div class="store-list">
      {#each filtered as store}
        <button
          type="button"
          class="store-card"
          class:selected={activeStore.id === store.id}
          on:click={() => (selectedId = store.id)}
        >
          <h3>{store.name}</h3>
          <p class="addr">{store.address}</p>
          <div class="meta">
            <span>{store.phone}</span>
            <span>{store.hours}</span>
          </div>
        </button>
      {:else}
        <p class="empty">No Telebey stores match "{query}".</p>
      {/each}
    </div>

    {#if activeStore}
      <div class="map-panel">
        <div class="map-live">
          <span class="dot"></span>
          <span>Network Live in {activeStore.city} Area</span>
        </div>

        {#each data.stores as s (s.id)}
          <button
            type="button"
            class="map-pin"
            class:active={activeStore.id === s.id}
            style="left:{s.pinX};top:{s.pinY}"
            on:click={() => (selectedId = s.id)}
          >
            <span class="pin-dot"></span>
            <span class="pin-label">{s.name}</span>
          </button>
        {/each}

        <div class="map-detail">
          <strong>{activeStore.name}</strong>
          <span>{activeStore.address} · {activeStore.hours}</span>
        </div>
      </div>
    {/if}
  </div>
</section>

<style>
  .store-hero {
    padding: 3.5rem 0;
    background: #f8fbff;
    border-bottom: 1px solid var(--ad-line);
  }

  .store-hero h1 {
    font-size: clamp(2.1rem, 4.5vw, 3rem);
    margin-bottom: 0.75rem;
  }

  .store-hero p {
    margin: 0 0 1.75rem;
    max-width: 38rem;
    color: var(--ad-muted);
    font-size: 1.05rem;
    line-height: 1.6;
  }

  .store-search input {
    width: 100%;
    max-width: 28rem;
    height: 3.1rem;
    padding: 0 1.15rem;
    border-radius: 14px;
    border: 1px solid var(--ad-line);
    background: #ffffff;
    font-size: 0.95rem;
  }

  .store-body {
    padding: 3rem 0 5rem;
  }

  .store-grid {
    display: grid;
    grid-template-columns: 360px minmax(0, 1fr);
    gap: 2rem;
  }

  .store-list {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .store-card {
    text-align: left;
    padding: 1.5rem;
    border-radius: 20px;
    border: 1px solid var(--ad-line);
    background: #ffffff;
    cursor: pointer;
    box-shadow: var(--shadow-md);
    transition: border-color 150ms ease;
  }

  .store-card.selected {
    border-color: var(--ad-ink);
    box-shadow: 0 0 0 1px rgba(18, 20, 23, 0.1), var(--shadow-md);
  }

  .store-card h3 {
    font-size: 1.15rem;
    margin-bottom: 0.4rem;
  }

  .addr {
    margin: 0 0 1rem;
    color: var(--ad-muted);
    font-size: 0.9rem;
  }

  .meta {
    display: grid;
    gap: 0.35rem;
    padding-top: 0.85rem;
    border-top: 1px solid var(--ad-line);
    font-size: 0.85rem;
    font-weight: 500;
    color: var(--ad-text);
  }

  .map-panel {
    position: relative;
    min-height: 520px;
    border-radius: 28px;
    border: 1px solid var(--ad-line);
    background:
      linear-gradient(rgba(18, 20, 23, 0.04) 1px, transparent 1px),
      linear-gradient(90deg, rgba(18, 20, 23, 0.04) 1px, transparent 1px),
      var(--ad-band);
    background-size: 40px 40px;
    overflow: hidden;
  }

  .map-live {
    position: absolute;
    top: 1.25rem;
    left: 1.25rem;
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.55rem 0.95rem;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.92);
    border: 1px solid var(--ad-line);
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #16a34a;
  }

  .map-pin {
    position: absolute;
    transform: translate(-50%, -50%);
    border: 0;
    background: none;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.35rem;
  }

  .pin-dot {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #64748b;
    border: 3px solid #ffffff;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
  }

  .map-pin.active .pin-dot {
    width: 24px;
    height: 24px;
    background: var(--ad-ink);
  }

  .pin-label {
    padding: 0.25rem 0.6rem;
    border-radius: 999px;
    background: var(--ad-ink);
    color: #ffffff;
    font-size: 0.72rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .map-detail {
    position: absolute;
    left: 1.25rem;
    right: 1.25rem;
    bottom: 1.25rem;
    padding: 1rem 1.25rem;
    border-radius: 16px;
    background: rgba(255, 255, 255, 0.95);
    border: 1px solid var(--ad-line);
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.9rem;
  }

  .map-detail span {
    color: var(--ad-muted);
  }

  @media (max-width: 900px) {
    .store-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
