<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import type { HomeNetProperty } from '$lib/server/homenetStore';

  export let data;

  let purpose: 'all' | 'buy' | 'rent' =
    data.initialFilter.purpose === 'buy' || data.initialFilter.purpose === 'rent' ? data.initialFilter.purpose : 'all';
  let category = data.initialFilter.category || 'all';
  let city = data.initialFilter.city || 'all';
  let minBeds = 0;
  let query = data.initialFilter.q || '';
  let savedOnly = false;
  let favs = new Set<string>(data.favoriteIds ?? []);

  const CATEGORIES = [
    { key: 'all', label: 'All types' },
    { key: 'villa', label: 'Villas' },
    { key: 'house', label: 'Houses' },
    { key: 'apartment', label: 'Apartments' },
    { key: 'office', label: 'Offices' },
    { key: 'plot', label: 'Plots' }
  ];

  $: needle = query.trim().toLowerCase();
  $: filtered = (data.properties as HomeNetProperty[]).filter((p) => {
    if (purpose !== 'all' && p.purpose !== purpose) return false;
    if (category !== 'all' && p.category !== category) return false;
    if (city !== 'all' && p.city !== city) return false;
    if (minBeds > 0 && p.bedrooms < minBeds) return false;
    if (savedOnly && !favs.has(p.id)) return false;
    if (
      needle &&
      !`${p.title} ${p.city} ${p.neighborhood} ${p.address} ${p.category} ${p.description}`.toLowerCase().includes(needle)
    ) {
      return false;
    }
    return true;
  });

  $: featured = filtered.filter((p) => p.featured).slice(0, 3);

  function fmtPrice(p: HomeNetProperty): string {
    const num = p.price.toLocaleString('en-US', { style: 'currency', currency: p.currency || 'USD', maximumFractionDigits: 0 });
    if (p.pricePeriod === 'month') return `${num} / mo`;
    if (p.pricePeriod === 'year') return `${num} / yr`;
    return num;
  }

  async function toggleSave(propertyId: string) {
    if (!data.user) {
      window.location.href = `/login?redirectTo=${encodeURIComponent('/homenet')}`;
      return;
    }
    const next = new Set(favs);
    const was = next.has(propertyId);
    if (was) next.delete(propertyId);
    else next.add(propertyId);
    favs = next;
    try {
      const res = await fetch('/api/homenet/favorites', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ propertyId })
      });
      if (!res.ok) throw new Error('failed');
    } catch {
      const revert = new Set(favs);
      if (was) revert.add(propertyId);
      else revert.delete(propertyId);
      favs = revert;
    }
  }
</script>

<SeoHead
  title="HomeNet — Real Estate by Arabic Diraco"
  description="Browse verified homes, luxury villas, apartments, and commercial offices to buy or rent on HomeNet."
/>

<div class="au-page hn">
  <header class="au-hero hn-hero">
    <div>
      <p class="au-hero-small">Real estate · Buy &amp; rent</p>
      <h1 class="au-hero-big">HomeNet</h1>
      <p class="hn-sub">
        {data.stats.activeProperties} verified listings across {data.cities.length} cities · {data.stats.forSale} for sale · {data.stats.forRent} for rent
      </p>
    </div>
    <div class="hn-hero-actions">
      <a class="ad-btn ad-btn--auto" href="/homenet/submit">+ List a property</a>
    </div>
  </header>

  <!-- Search & filter toolbar -->
  <section class="hn-search-bar" aria-label="Filter properties">
    <div class="hn-top-row">
      <div class="hn-seg" role="radiogroup" aria-label="Buy or rent">
        <button type="button" role="radio" aria-checked={purpose === 'all'} on:click={() => (purpose = 'all')}>All</button>
        <button type="button" role="radio" aria-checked={purpose === 'buy'} on:click={() => (purpose = 'buy')}>Buy</button>
        <button type="button" role="radio" aria-checked={purpose === 'rent'} on:click={() => (purpose = 'rent')}>Rent</button>
      </div>

      <input
        class="hn-input"
        type="search"
        bind:value={query}
        placeholder="Search city, neighborhood, villa, apartment, office…"
        aria-label="Search properties"
      />

      <select class="hn-select" bind:value={city} aria-label="City">
        <option value="all">All cities</option>
        {#each data.cities as c}
          <option value={c}>{c}</option>
        {/each}
      </select>

      <select class="hn-select" bind:value={minBeds} aria-label="Minimum bedrooms">
        <option value={0}>Any beds</option>
        <option value={1}>1+ beds</option>
        <option value={2}>2+ beds</option>
        <option value={3}>3+ beds</option>
        <option value={4}>4+ beds</option>
        <option value={5}>5+ beds</option>
      </select>
    </div>

    <div class="hn-chips" role="radiogroup" aria-label="Property type">
      {#each CATEGORIES as c}
        <button type="button" role="radio" aria-checked={category === c.key} on:click={() => (category = c.key)}>
          {c.label}
        </button>
      {/each}
      {#if data.user}
        <button type="button" class="hn-fav-filter" class:on={savedOnly} on:click={() => (savedOnly = !savedOnly)}>
          Saved ({favs.size})
        </button>
      {/if}
    </div>
  </section>

  <!-- Featured spotlight -->
  {#if featured.length > 0 && !needle && category === 'all' && city === 'all' && minBeds === 0 && !savedOnly}
    <section class="au-section" aria-labelledby="hn-feat">
      <div class="au-section-head">
        <h2 class="au-section-title" id="hn-feat">Featured properties</h2>
      </div>
      <div class="hn-grid hn-grid--featured">
        {#each featured as p (p.id)}
          <article class="hn-card hn-card--feat">
            <a class="hn-media" href="/homenet/{p.slug}">
              <img src={p.images[0]} alt={p.title} loading="lazy" />
              <span class="hn-badge">{p.purpose === 'rent' ? 'For Rent' : 'For Sale'}</span>
              <span class="hn-pill-feat">Featured</span>
            </a>
            <button
              type="button"
              class="hn-heart"
              class:on={favs.has(p.id)}
              aria-label={favs.has(p.id) ? `Remove ${p.title} from saved` : `Save ${p.title}`}
              on:click={() => toggleSave(p.id)}
            >
              <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 20.5s-7.5-4.8-9.5-9.2C1 8 3 4.5 6.8 4.5c2.1 0 3.7 1.1 5.2 2.8 1.5-1.7 3.1-2.8 5.2-2.8C21 4.5 23 8 21.5 11.3c-2 4.4-9.5 9.2-9.5 9.2z" /></svg>
            </button>
            <div class="hn-card-body">
              <div class="hn-price">{fmtPrice(p)}</div>
              <h3 class="hn-title"><a href="/homenet/{p.slug}">{p.title}</a></h3>
              <p class="hn-loc">{p.neighborhood ? `${p.neighborhood}, ` : ''}{p.city}</p>
              <div class="hn-specs">
                {#if p.bedrooms > 0}<span>{p.bedrooms} bd</span>{/if}
                <span>{p.bathrooms} ba</span>
                <span>{p.areaSqft.toLocaleString()} sq ft</span>
                <span class="hn-cat">{p.category}</span>
              </div>
            </div>
          </article>
        {/each}
      </div>
    </section>
  {/if}

  <!-- All matching properties -->
  <section class="au-section" aria-labelledby="hn-all">
    <div class="au-section-head">
      <h2 class="au-section-title" id="hn-all">
        {filtered.length} {filtered.length === 1 ? 'property' : 'properties'}
      </h2>
    </div>

    {#if filtered.length === 0}
      <div class="hn-empty">
        <strong>No properties match your filters</strong>
        <p>Try clearing a filter or searching another city.</p>
        <button
          type="button"
          class="ad-btn ad-btn--auto"
          on:click={() => {
            purpose = 'all';
            category = 'all';
            city = 'all';
            minBeds = 0;
            query = '';
            savedOnly = false;
          }}
        >
          Reset filters
        </button>
      </div>
    {:else}
      <div class="hn-grid">
        {#each filtered as p (p.id)}
          <article class="hn-card">
            <a class="hn-media" href="/homenet/{p.slug}">
              <img src={p.images[0]} alt={p.title} loading="lazy" />
              <span class="hn-badge">{p.purpose === 'rent' ? 'For Rent' : 'For Sale'}</span>
            </a>
            <button
              type="button"
              class="hn-heart"
              class:on={favs.has(p.id)}
              aria-label={favs.has(p.id) ? `Remove ${p.title} from saved` : `Save ${p.title}`}
              on:click={() => toggleSave(p.id)}
            >
              <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 20.5s-7.5-4.8-9.5-9.2C1 8 3 4.5 6.8 4.5c2.1 0 3.7 1.1 5.2 2.8 1.5-1.7 3.1-2.8 5.2-2.8C21 4.5 23 8 21.5 11.3c-2 4.4-9.5 9.2-9.5 9.2z" /></svg>
            </button>
            <div class="hn-card-body">
              <div class="hn-price">{fmtPrice(p)}</div>
              <h3 class="hn-title"><a href="/homenet/{p.slug}">{p.title}</a></h3>
              <p class="hn-loc">{p.neighborhood ? `${p.neighborhood}, ` : ''}{p.city}</p>
              <div class="hn-specs">
                {#if p.bedrooms > 0}<span>{p.bedrooms} bd</span>{/if}
                <span>{p.bathrooms} ba</span>
                <span>{p.areaSqft.toLocaleString()} sq ft</span>
                <span class="hn-cat">{p.category}</span>
              </div>
            </div>
          </article>
        {/each}
      </div>
    {/if}
  </section>

  <!-- Verified Agents -->
  {#if data.agents.length > 0}
    <section class="au-section" aria-labelledby="hn-agents">
      <div class="au-section-head">
        <h2 class="au-section-title" id="hn-agents">Verified advisors</h2>
      </div>
      <div class="hn-agents">
        {#each data.agents as agent (agent.id)}
          <div class="hn-agent">
            <img src={agent.avatarUrl} alt={agent.name} class="hn-agent-img" />
            <div class="hn-agent-info">
              <div class="hn-agent-head">
                <strong>{agent.name}</strong>
                <span class="hn-rating">★ {agent.rating.toFixed(1)}</span>
              </div>
              <p class="hn-agent-role">{agent.agency} · {agent.city}</p>
              <p class="hn-agent-bio">{agent.bio}</p>
              <div class="hn-agent-meta">
                <span>{agent.listingsCount ?? 0} active listings</span>
                {#if agent.phone}<a href="tel:{agent.phone}">{agent.phone}</a>{/if}
              </div>
            </div>
          </div>
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .hn-hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1.5rem;
    flex-wrap: wrap;
  }

  .hn-sub {
    margin: 0.4rem 0 0;
    color: var(--ad-muted);
    font-size: 0.9375rem;
  }

  .hn-search-bar {
    margin-top: 1.5rem;
    padding: 1rem;
    border-radius: var(--radius-xl, 18px);
    background: var(--ad-band);
    display: grid;
    gap: 0.85rem;
  }

  .hn-top-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
    align-items: center;
  }

  .hn-seg {
    display: inline-flex;
    padding: 0.2rem;
    border-radius: 999px;
    background: #fff;
    border: 1px solid var(--ad-line);
  }

  .hn-seg button {
    border: 0;
    background: transparent;
    padding: 0.45rem 0.95rem;
    border-radius: 999px;
    font: inherit;
    font-size: 0.875rem;
    font-weight: 700;
    color: var(--ad-muted);
    cursor: pointer;
  }

  .hn-seg button[aria-checked='true'] {
    background: var(--ad-ink);
    color: #fff;
  }

  .hn-input {
    flex: 1 1 16rem;
    height: 2.65rem;
    padding: 0 1rem;
    border: 1px solid var(--ad-line);
    border-radius: var(--radius-md, 10px);
    background: #fff;
    font: inherit;
    font-size: 0.9375rem;
    color: var(--ad-ink);
  }

  .hn-select {
    height: 2.65rem;
    padding: 0 0.9rem;
    border: 1px solid var(--ad-line);
    border-radius: var(--radius-md, 10px);
    background: #fff;
    font: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ad-ink);
    cursor: pointer;
  }

  .hn-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }

  .hn-chips button {
    border: 0;
    border-radius: 999px;
    padding: 0.42rem 0.9rem;
    background: #fff;
    color: var(--ad-muted);
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 700;
    cursor: pointer;
  }

  .hn-chips button[aria-checked='true'],
  .hn-fav-filter.on {
    background: var(--ad-ink);
    color: #fff;
  }

  .hn-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.35rem;
  }

  .hn-card {
    position: relative;
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-xl, 18px);
    background: #fff;
    border: 1px solid var(--ad-line);
    overflow: hidden;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  .hn-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 14px 30px rgba(18, 20, 23, 0.08);
  }

  .hn-media {
    position: relative;
    display: block;
    aspect-ratio: 16 / 10;
    background: var(--ad-band);
    overflow: hidden;
  }

  .hn-media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .hn-badge {
    position: absolute;
    top: 0.75rem;
    left: 0.75rem;
    padding: 0.28rem 0.7rem;
    border-radius: 999px;
    background: rgba(18, 20, 23, 0.86);
    color: #fff;
    font-size: 0.75rem;
    font-weight: 700;
  }

  .hn-pill-feat {
    position: absolute;
    top: 0.75rem;
    left: 5.5rem;
    padding: 0.28rem 0.65rem;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.94);
    color: var(--ad-ink);
    font-size: 0.75rem;
    font-weight: 700;
  }

  .hn-heart {
    position: absolute;
    top: 0.65rem;
    right: 0.65rem;
    width: 2.25rem;
    height: 2.25rem;
    border: 0;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.92);
    color: var(--ad-ink);
    display: grid;
    place-items: center;
    cursor: pointer;
    box-shadow: 0 4px 12px rgba(18, 20, 23, 0.14);
  }

  .hn-heart svg {
    width: 1.1rem;
    height: 1.1rem;
    fill: none;
  }

  .hn-heart.on {
    color: #dc2626;
  }

  .hn-heart.on svg {
    fill: #dc2626;
  }

  .hn-card-body {
    padding: 1.1rem 1.15rem 1.2rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .hn-price {
    font-family: var(--ad-heading-font);
    font-size: 1.25rem;
    font-weight: 800;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .hn-title {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
    line-height: 1.3;
    color: var(--ad-ink);
  }

  .hn-title a {
    color: inherit;
    text-decoration: none;
  }

  .hn-title a:hover {
    text-decoration: underline;
  }

  .hn-loc {
    margin: 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .hn-specs {
    margin-top: 0.45rem;
    padding-top: 0.65rem;
    border-top: 1px solid var(--ad-line);
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem 0.8rem;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  .hn-cat {
    margin-left: auto;
    text-transform: capitalize;
    color: var(--ad-ink);
  }

  .hn-agents {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.15rem;
  }

  .hn-agent {
    display: flex;
    gap: 1rem;
    padding: 1.15rem;
    border-radius: var(--radius-xl, 18px);
    background: var(--ad-band);
    align-items: flex-start;
  }

  .hn-agent-img {
    width: 4rem;
    height: 4rem;
    border-radius: 50%;
    object-fit: cover;
    flex: none;
  }

  .hn-agent-info {
    flex: 1;
    min-width: 0;
  }

  .hn-agent-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  .hn-rating {
    font-size: 0.8125rem;
    font-weight: 700;
    color: var(--ad-ink);
  }

  .hn-agent-role {
    margin: 0.15rem 0 0;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  .hn-agent-bio {
    margin: 0.45rem 0 0;
    font-size: 0.875rem;
    line-height: 1.45;
    color: var(--ad-ink);
  }

  .hn-agent-meta {
    margin-top: 0.55rem;
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .hn-agent-meta a {
    color: var(--ad-ink);
    font-weight: 600;
    text-decoration: none;
  }

  .hn-empty {
    padding: 2.5rem 1.5rem;
    text-align: center;
    border-radius: var(--radius-xl, 18px);
    background: var(--ad-band);
    display: grid;
    justify-items: center;
    gap: 0.5rem;
  }

  .hn-empty p {
    margin: 0 0 0.5rem;
    color: var(--ad-muted);
  }

  @media (max-width: 960px) {
    .hn-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .hn-agents {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .hn-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
