<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import MessageForm from '$components/common/MessageForm.svelte';
  import SeoHead from '$components/common/SeoHead.svelte';
  import Sticker from '$lib/components/homenet/Sticker.svelte';
  import dubaiSvg from '$lib/homenet/assets/hero-dubai.svg?raw';
  import { dubaiSky } from '$lib/homenet/dubaiSky';
  import { deviceSaves, toggleSave } from '$lib/stores/deviceSaves';
  import type { HomeNetProperty } from '$lib/server/homenetStore';

  export let data;
  export let form;

  /** The Dubai banner follows the real clock in Dubai; `?time=21:00` previews another hour. */
  let now = new Date();
  onMount(() => {
    now = new Date();
    const timer = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(timer);
  });
  $: sky = dubaiSky(now, $page.url.searchParams.get('time'));

  type SearchTab = 'buy' | 'rent' | 'villa' | 'apartment' | 'office' | 'all';
  let activeTab: SearchTab = 'all';
  let query = '';
  let city = 'all';
  let lastFilterKey = '';

  $: filterKey = `${data.initialFilter.purpose}|${data.initialFilter.category}|${data.initialFilter.city}|${data.initialFilter.q}`;
  $: if (filterKey !== lastFilterKey) {
    lastFilterKey = filterKey;
    activeTab =
      data.initialFilter.purpose === 'rent'
        ? 'rent'
        : data.initialFilter.purpose === 'buy'
          ? 'buy'
          : data.initialFilter.category === 'villa'
            ? 'villa'
            : data.initialFilter.category === 'apartment'
              ? 'apartment'
              : data.initialFilter.category === 'office'
                ? 'office'
                : 'all';
    query = data.initialFilter.q || '';
    city = data.initialFilter.city || 'all';
  }

  let minPrice = 0;
  let maxPrice = 0;
  let minBeds = 0;
  let showSuggest = false;
  let favs = new Set<string>(data.favoriteIds ?? []);
  // Without an account the saved homes are in this browser.
  $: if (!data.user) favs = new Set($deviceSaves.filter((s) => s.kind === 'home').map((s) => s.id));

  const TABS: { key: SearchTab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'buy', label: 'Buy' },
    { key: 'rent', label: 'Rent' },
    { key: 'villa', label: 'Villas' },
    { key: 'apartment', label: 'Apartments' },
    { key: 'office', label: 'Commercial' }
  ];

  const MIN_PRICES = [
    { value: 0, label: 'From AED 0' },
    { value: 150000, label: 'AED 150,000+' },
    { value: 500000, label: 'AED 500,000+' },
    { value: 2000000, label: 'AED 2,000,000+' },
    { value: 5000000, label: 'AED 5,000,000+' },
    { value: 10000000, label: 'AED 10,000,000+' }
  ];

  const MAX_PRICES = [
    { value: 0, label: 'No maximum' },
    { value: 350000, label: 'Up to AED 350,000' },
    { value: 1500000, label: 'Up to AED 1,500,000' },
    { value: 5000000, label: 'Up to AED 5,000,000' },
    { value: 15000000, label: 'Up to AED 15,000,000' },
    { value: 25000000, label: 'Up to AED 25,000,000' }
  ];

  const WHY_CARDS = [
    {
      title: 'Real prices',
      text: 'Prices, rents and yields per area are counted from the open records of the Dubai Land Department.'
    },
    {
      title: 'All costs at once',
      text: 'The mortgage calculator shows the monthly payment, your down payment and the fees of the Land Department.'
    },
    {
      title: 'Clear answers',
      text: 'What buying and renting costs, what papers you need, and what a landlord may ask.'
    }
  ];

  const aed = (n: number) => `AED ${Math.round(n).toLocaleString('en-US')}`;

  $: allProps = data.properties as HomeNetProperty[];
  $: needle = query.trim().toLowerCase();

  interface SuggestionItem {
    title: string;
    sub: string;
    count?: number;
    kind: 'neighborhood' | 'property';
    slug?: string;
  }

  function applySuggestion(s: SuggestionItem) {
    if (s.kind === 'property' && s.slug) {
      window.location.href = `/homenet/${s.slug}`;
      return;
    }
    query = s.title;
    city = 'all';
    showSuggest = false;
  }

  $: suggestions = (() => {
    if (!needle) {
      const districtCounts = new Map<string, number>();
      for (const p of allProps) {
        if (p.neighborhood) {
          districtCounts.set(p.neighborhood, (districtCounts.get(p.neighborhood) ?? 0) + 1);
        }
      }
      return [...districtCounts.entries()].slice(0, 7).map(
        ([name, count]): SuggestionItem => ({
          title: name,
          sub: 'Dubai district',
          count,
          kind: 'neighborhood'
        })
      );
    }

    const out: SuggestionItem[] = [];
    const seen = new Set<string>();

    for (const p of allProps) {
      if (p.neighborhood && p.neighborhood.toLowerCase().includes(needle) && !seen.has(`n:${p.neighborhood}`)) {
        seen.add(`n:${p.neighborhood}`);
        const count = allProps.filter((x) => x.neighborhood === p.neighborhood).length;
        out.push({ title: p.neighborhood, sub: 'Dubai district', count, kind: 'neighborhood' });
      }
    }

    for (const p of allProps) {
      if (p.title.toLowerCase().includes(needle) && out.length < 7) {
        out.push({
          title: p.title,
          sub: `${p.neighborhood ? `${p.neighborhood}, ` : ''}Dubai`,
          kind: 'property',
          slug: p.slug
        });
      }
    }

    return out.slice(0, 7);
  })();

  $: filtered = allProps.filter((p) => {
    if (activeTab === 'buy' && p.purpose !== 'buy') return false;
    if (activeTab === 'rent' && p.purpose !== 'rent') return false;
    if (activeTab === 'villa' && p.category !== 'villa' && p.category !== 'house') return false;
    if (activeTab === 'apartment' && p.category !== 'apartment') return false;
    if (activeTab === 'office' && p.category !== 'office' && p.category !== 'plot') return false;
    if (city !== 'all' && p.city !== city) return false;
    if (minBeds > 0 && p.bedrooms < minBeds) return false;
    if (minPrice > 0 && p.price < minPrice) return false;
    if (maxPrice > 0 && p.price > maxPrice) return false;
    if (
      needle &&
      !`${p.title} ${p.city} ${p.neighborhood} ${p.address} ${p.category} ${p.description}`
        .toLowerCase()
        .includes(needle)
    ) {
      return false;
    }
    return true;
  });

  $: featured = filtered.filter((p) => p.featured).slice(0, 2);

  function fmtPrice(p: HomeNetProperty): string {
    const num = `AED ${Math.round(p.price).toLocaleString('en-US')}`;
    if (p.pricePeriod === 'month') return `${num} / mo`;
    if (p.pricePeriod === 'year') return `${num} / yr`;
    return num;
  }

  function sqm(sqft: number): number {
    return Math.round(sqft * 0.092903);
  }

  async function toggleFavorite(e: MouseEvent, propertyId: string) {
    e.preventDefault();
    e.stopPropagation();
    if (!data.user) {
      const home = data.properties.find((p) => p.id === propertyId);
      toggleSave({ kind: 'home', id: propertyId, title: home?.title ?? 'Home' });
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

  function scrollToResults() {
    showSuggest = false;
    const el = document.getElementById('listings');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
</script>

<SeoHead
  title="HomeNet: homes in Dubai"
  description="Homes in Dubai to buy and rent, real prices per area, a mortgage calculator and answers about buying and renting."
/>

<svelte:window on:click={() => (showSuggest = false)} />

<div class="fn-wrap">
  <!-- Live Animated Dubai Banner (follows real Dubai time with swaying palms) -->
  <section class="fn-hero-wrap">
    <div class="fn-art-wrap">
      <div class="fn-art" style={sky} role="img" aria-label="HomeNet Dubai residences skyline">
        {@html dubaiSvg}
      </div>
    </div>

    {#if allProps.length === 0}
      <div class="fn-search-box fn-start">
        <h1>Find a home in Dubai</h1>
        <p>No homes are listed on HomeNet yet. Tell us what you are looking for, or see what homes really cost first.</p>
        <div class="fn-start-links">
          <a class="ad-btn ad-btn--auto" href="#request">Tell us what you want</a>
          <a class="ad-btn ad-btn--outline ad-btn--auto" href="/homenet/market">See real prices</a>
        </div>
      </div>
    {:else}
      <!-- Search panel -->
      <div class="fn-search-box" role="search">
        <h1 class="sr-only">Homes in Dubai to buy and rent</h1>
        <div class="fn-tabs" role="tablist" aria-label="Property search type">
          {#each TABS as tab}
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              class="fn-tab"
              class:active={activeTab === tab.key}
              on:click={() => (activeTab = tab.key)}
            >
              {tab.label}
            </button>
          {/each}
        </div>

        <form class="fn-search-row" on:submit|preventDefault={scrollToResults}>
          <div class="fn-input-wrap" role="presentation" on:click|stopPropagation>
            <svg class="fn-pin" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <input
              type="text"
              class="fn-field"
              bind:value={query}
              on:focus={() => (showSuggest = true)}
              placeholder="Search Dubai district, villa, apartment or address…"
              aria-label="Search location or property"
            />
            {#if query}
              <button
                type="button"
                class="fn-clear"
                aria-label="Clear search"
                on:click={() => {
                  query = '';
                  city = 'all';
                }}
              >×</button>
            {/if}

            {#if showSuggest && suggestions.length > 0}
              <div class="fn-suggest" role="listbox">
                {#each suggestions as s}
                  <button type="button" class="fn-suggest-item" on:click={() => applySuggestion(s)}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0071B3" stroke-width="2">
                      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    <span class="fn-suggest-text">
                      <strong>{s.title}</strong>
                      <small>{s.sub}</small>
                    </span>
                    {#if s.count !== undefined}
                      <span class="fn-suggest-count">{s.count}</span>
                    {/if}
                  </button>
                {/each}
              </div>
            {/if}
          </div>

          <select class="fn-select" bind:value={minBeds} aria-label="Bedrooms">
            <option value={0}>Any beds</option>
            <option value={1}>1+ beds</option>
            <option value={2}>2+ beds</option>
            <option value={3}>3+ beds</option>
            <option value={4}>4+ beds</option>
          </select>

          <select class="fn-select" bind:value={minPrice} aria-label="Minimum price">
            {#each MIN_PRICES as p}
              <option value={p.value}>{p.label}</option>
            {/each}
          </select>

          <select class="fn-select" bind:value={maxPrice} aria-label="Maximum price">
            {#each MAX_PRICES as p}
              <option value={p.value}>{p.label}</option>
            {/each}
          </select>

          <button type="submit" class="fn-search-btn">Search</button>
        </form>
      </div>
    {/if}

    <!-- Quick Action Cards Row (Swipeable on Mobile) -->
    <div class="fn-quick-row">
      <a href="/homenet/agents" class="fn-quick-card">
        <div>
          <strong>Help with buying and renting</strong>
          <span>Costs, papers and rules in Dubai</span>
        </div>
        <Sticker name="advisor" size="46px" />
      </a>
      <a href="/homenet/mortgage" class="fn-quick-card">
        <div>
          <strong>Mortgage calculator</strong>
          <span>Your monthly payment in dirhams</span>
        </div>
        <Sticker name="mortgage" size="46px" />
      </a>
      {#if allProps.length > 0}
        <a href="/homenet/wishlist" class="fn-quick-card">
          <div>
            <strong>Saved homes ({favs.size})</strong>
            <span>Compare them side by side</span>
          </div>
          <Sticker name="saved" size="46px" />
        </a>
      {:else}
        <a href="/homenet/submit" class="fn-quick-card">
          <div>
            <strong>Sell or rent out your home</strong>
            <span>Tell us about it</span>
          </div>
          <Sticker name="signin" size="46px" />
        </a>
      {/if}
      <a href="/homenet/market" class="fn-quick-card">
        <div>
          <strong>Dubai market figures</strong>
          <span>Real prices, rents and yields by area</span>
        </div>
        <Sticker name="market" size="46px" />
      </a>
    </div>
  </section>

  <!-- Featured + "Have a question?" 3-Column Row -->
  {#if featured.length > 0 && !needle && minPrice === 0 && maxPrice === 0 && minBeds === 0}
    <section class="fn-section">
      <div class="fn-sec-head">
        <h2>Featured homes</h2>
      </div>

      <div class="fn-featured-3col">
        {#each featured as p (p.id)}
          <article class="fn-prop-card">
            <a href="/homenet/{p.slug}" class="fn-prop-media">
              <img src={p.images[0] || '/homenet/images/house.jpg'} alt={p.title} loading="lazy" />
              <span class="fn-tag">{p.purpose === 'rent' ? 'For rent' : 'For sale'}</span>
              <button
                type="button"
                class="fn-heart"
                class:saved={favs.has(p.id)}
                aria-label={favs.has(p.id) ? 'Remove from wishlist' : 'Save to wishlist'}
                on:click={(e) => toggleFavorite(e, p.id)}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill={favs.has(p.id) ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                </svg>
              </button>
            </a>
            <div class="fn-prop-info">
              <a href="/homenet/{p.slug}" class="fn-prop-title">{p.title}</a>
              <p class="fn-prop-loc">{p.neighborhood ? `${p.neighborhood}, ${p.city}` : p.city}</p>
              <p class="fn-prop-price">{fmtPrice(p)} <span class="fn-kk">{p.purpose === 'buy' ? 'asking price' : ''}</span></p>
              <p class="fn-prop-specs">
                <span>{sqm(p.areaSqft)} m² ({p.areaSqft.toLocaleString('en-US')} sq ft)</span>
                {#if p.bedrooms > 0}<span>· {p.bedrooms} bed</span>{/if}
                <span>· {p.bathrooms} bath</span>
              </p>
              {#if p.agent}
                <a href="/homenet/agents/{p.agent.id}" class="fn-prop-agent">{p.agent.agency || p.agent.name}</a>
              {/if}
            </div>
          </article>
        {/each}

        <aside class="fn-help-card">
          <h3>Have a question?</h3>
          <div class="fn-help-banner">
            <p class="fn-help-lead">What buying and renting in Dubai costs, and what papers you need.</p>
          </div>
          <p class="fn-help-copy">Can't find your answer? Send us your question.</p>
          <a href="/homenet/agents" class="fn-help-link">Read the answers ›</a>
        </aside>
      </div>
    </section>
  {/if}

  <!-- All Matching Listings -->
  {#if allProps.length > 0}
    <section id="listings" class="fn-section">
      <div class="fn-sec-head">
        <h2>{filtered.length} {filtered.length === 1 ? 'property' : 'properties'} in Dubai</h2>
        {#if activeTab !== 'all' || city !== 'all' || minBeds > 0 || minPrice > 0 || maxPrice > 0 || needle}
          <button
            type="button"
            class="ad-btn ad-btn--outline"
            on:click={() => {
              activeTab = 'all';
              city = 'all';
              minBeds = 0;
              minPrice = 0;
              maxPrice = 0;
              query = '';
            }}
          >
            Reset filters
          </button>
        {/if}
      </div>

      {#if filtered.length === 0}
        <div class="fn-empty">
          <h3>No properties match your current filters</h3>
          <p>Try widening your AED price range, switching Buy/Rent, or clearing the search term.</p>
        </div>
      {:else}
        <div class="fn-grid">
          {#each filtered as p (p.id)}
            <article class="fn-prop-card">
              <a href="/homenet/{p.slug}" class="fn-prop-media">
                <img src={p.images[0] || '/homenet/images/house.jpg'} alt={p.title} loading="lazy" />
                <span class="fn-tag">{p.purpose === 'rent' ? 'For rent' : 'For sale'}</span>
                <span class="fn-cat">{p.category}</span>
                <button
                  type="button"
                  class="fn-heart"
                  class:saved={favs.has(p.id)}
                  aria-label={favs.has(p.id) ? 'Remove from wishlist' : 'Save to wishlist'}
                  on:click={(e) => toggleFavorite(e, p.id)}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill={favs.has(p.id) ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                  </svg>
                </button>
              </a>
              <div class="fn-prop-info">
                <a href="/homenet/{p.slug}" class="fn-prop-title">{p.title}</a>
                <p class="fn-prop-loc">{p.neighborhood ? `${p.neighborhood}, ${p.city}` : p.city}</p>
                <p class="fn-prop-price">{fmtPrice(p)}</p>
                <p class="fn-prop-specs">
                  <span>{sqm(p.areaSqft)} m² ({p.areaSqft.toLocaleString('en-US')} sq ft)</span>
                  {#if p.bedrooms > 0}<span>· {p.bedrooms} bed</span>{/if}
                  <span>· {p.bathrooms} bath</span>
                </p>
                {#if p.agent}
                  <a href="/homenet/agents/{p.agent.id}" class="fn-prop-agent">{p.agent.agency || p.agent.name}</a>
                {/if}
              </div>
            </article>
          {/each}
        </div>
      {/if}
    </section>
  {/if}

  <!-- What homes cost: real figures, with or without listings -->
  <section class="fn-section">
    <div class="fn-sec-head">
      <div>
        <h2>What homes in Dubai cost</h2>
        <span class="fn-sec-meta">
          Apartments, counted from {data.market.city.sales.toLocaleString('en-US')} registered sales. Average {aed(data.market.city.price)} per sq ft.
        </span>
      </div>
      <a href="/homenet/market" class="fn-help-link">All {data.market.names.length} areas ›</a>
    </div>
    <ul class="fn-areas">
      {#each data.market.areas as area}
        <li>
          <strong>{area.name}</strong>
          <span>{aed(area.price)} per sq ft</span>
          <span class="fn-area-sub">{area.net.toFixed(1)}% yield a year · {area.sales.toLocaleString('en-US')} sales</span>
        </li>
      {/each}
    </ul>
  </section>

  <!-- Advisors, when there are any -->
  {#if data.agents.length > 0}
    <section class="fn-section">
      <div class="fn-sec-head">
        <h2>HomeNet advisors</h2>
        <a href="/homenet/agents" class="fn-help-link">View all advisors ›</a>
      </div>

      <div class="fn-agents-grid">
        {#each data.agents.slice(0, 4) as a (a.id)}
          <a href="/homenet/agents/{a.id}" class="ad-card fn-agent-card">
            <img src={a.avatarUrl || '/homenet/art/advisor-tariq.svg'} alt={a.name} class="fn-agent-avatar" />
            <div>
              <h3>{a.name}</h3>
              <p class="fn-agent-role">{a.role}</p>
              <p class="fn-agent-meta">{a.city} · {a.listingsCount} active {a.listingsCount === 1 ? 'listing' : 'listings'}</p>
            </div>
          </a>
        {/each}
      </div>
    </section>
  {/if}

  <section class="fn-section fn-request" id="request" aria-labelledby="request-h">
    <div>
      <h2 id="request-h">Tell us what you are looking for</h2>
      <p>
        Say what kind of home you want, where, and for how much. We write to you when we have something that fits. It costs
        nothing and you are not tied to anything.
      </p>
    </div>
    <MessageForm
      action="?/request"
      topic="homenet-wish"
      {form}
      messageLabel="Anything else we should know?"
      placeholder="For example: near a school, with parking, from March"
      messageRequired={false}
      submitLabel="Send my request"
      let:values
    >
      <div class="fn-pair">
        <label class="ad-field">
          <span>I want to</span>
          <select class="ad-input" name="wish" value={values.wish ?? 'Buy'}>
            <option>Buy</option>
            <option>Rent</option>
          </select>
        </label>
        <label class="ad-field">
          <span>Type of home</span>
          <select class="ad-input" name="type" value={values.type ?? 'Apartment'}>
            <option>Apartment</option>
            <option>Villa or house</option>
            <option>Office or shop</option>
            <option>Land</option>
          </select>
        </label>
        <label class="ad-field">
          <span>Area</span>
          <input class="ad-input" name="area" list="dubai-areas" maxlength="100" placeholder="Any area" value={values.area ?? ''} />
          <datalist id="dubai-areas">{#each data.market.names as name}<option value={name}></option>{/each}</datalist>
        </label>
        <label class="ad-field">
          <span>Budget in AED</span>
          <input class="ad-input" name="budget" inputmode="numeric" maxlength="40" placeholder="1,500,000" value={values.budget ?? ''} />
        </label>
        <label class="ad-field">
          <span>Bedrooms</span>
          <select class="ad-input" name="bedrooms" value={values.bedrooms ?? 'Any'}>
            {#each ['Any', 'Studio', '1', '2', '3', '4 or more'] as beds}<option>{beds}</option>{/each}
          </select>
        </label>
      </div>
    </MessageForm>
  </section>

  <!-- Why HomeNet Cards (Swipeable on Mobile) -->
  <section class="fn-section">
    <div class="fn-sec-head"><h2>What you can do here</h2></div>

    <div class="fn-why-cards">
      {#each WHY_CARDS as item}
        <article class="ad-card fn-why-card">
          <h3>{item.title}</h3>
          <p>{item.text}</p>
        </article>
      {/each}
    </div>
  </section>
</div>

<style>
  .fn-wrap {
    padding: 0.75rem var(--gutter) 3rem;
  }

  .fn-hero-wrap {
    padding-bottom: 1.75rem;
    border-bottom: 1px solid var(--ad-line);
    margin-bottom: 2.25rem;
  }

  .fn-art-wrap {
    width: 100%;
    overflow: hidden;
    border-radius: 14px 14px 0 0;
    margin-bottom: -6px;
  }

  .fn-art {
    width: 100%;
    height: auto;
    display: block;
  }

  .fn-art :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }

  .fn-search-box {
    background: #f7a100;
    border-radius: 10px;
    padding: 0.9rem 1.1rem 1.15rem;
    box-shadow: 0 10px 28px rgba(16, 18, 24, 0.08);
    position: relative;
    z-index: 10;
  }

  .fn-start {
    padding: 1.5rem 1.5rem 1.75rem;
    color: #121417;
  }

  .fn-start h1 {
    margin: 0;
    font-size: clamp(1.6rem, 3.4vw, 2.25rem);
  }

  .fn-start p {
    max-width: 38rem;
    margin: 0.5rem 0 1.1rem;
    line-height: 1.5;
  }

  .fn-start-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .fn-areas {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.9rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .fn-areas li {
    display: grid;
    gap: 0.2rem;
    padding: 1.1rem 1.25rem;
    border-radius: 14px;
    background: var(--ad-band);
  }

  .fn-area-sub {
    font-size: 0.85rem;
    color: var(--ad-muted);
  }

  .fn-request {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr);
    align-items: start;
    gap: 1.5rem 3rem;
    scroll-margin-top: 5rem;
  }

  .fn-request p {
    margin: 0.6rem 0 0;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .fn-pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  @media (max-width: 820px) {
    .fn-areas,
    .fn-request {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 480px) {
    .fn-pair {
      grid-template-columns: 1fr;
    }
  }

  .fn-tabs {
    display: flex;
    gap: 0.25rem;
    flex-wrap: wrap;
    margin-bottom: 0.75rem;
  }

  .fn-tab {
    border: none;
    background: transparent;
    color: #121417;
    font-size: 0.9rem;
    font-weight: 600;
    padding: 0.45rem 0.9rem;
    border-radius: 8px;
    cursor: pointer;
  }

  .fn-tab:hover {
    background: rgba(255, 255, 255, 0.2);
  }

  .fn-tab.active {
    background: #fff3d6;
    color: #121417;
  }

  .fn-search-row {
    display: grid;
    grid-template-columns: 1.65fr 0.75fr 0.85fr 0.85fr auto;
    gap: 0.55rem;
    align-items: center;
  }

  .fn-input-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  .fn-pin {
    position: absolute;
    left: 0.8rem;
    color: #0071b3;
    pointer-events: none;
  }

  .fn-field {
    width: 100%;
    height: 44px;
    padding: 0 2rem 0 2.35rem;
    border: 1px solid rgba(18, 20, 23, 0.14);
    border-radius: var(--radius-sm);
    background: #ffffff;
    font-size: 0.92rem;
    color: var(--ad-ink);
    outline: none;
  }

  .fn-field:focus {
    border-color: #0071b3;
    box-shadow: 0 0 0 3px rgba(0, 113, 179, 0.18);
  }

  .fn-clear {
    position: absolute;
    right: 0.55rem;
    border: none;
    background: #e5e7eb;
    color: #121417;
    width: 20px;
    height: 20px;
    border-radius: 999px;
    font-size: 0.85rem;
    line-height: 1;
    cursor: pointer;
  }

  .fn-suggest {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 10px;
    box-shadow: var(--shadow-lg);
    overflow: hidden;
    z-index: 30;
  }

  .fn-suggest-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.65rem 0.85rem;
    border: none;
    border-bottom: 1px solid var(--ad-line);
    background: #ffffff;
    text-align: left;
    cursor: pointer;
  }

  .fn-suggest-item:last-child {
    border-bottom: none;
  }

  .fn-suggest-item:hover {
    background: #f5f9fc;
  }

  .fn-suggest-text {
    display: flex;
    flex-direction: column;
    flex: 1;
  }

  .fn-suggest-text strong {
    font-size: 0.88rem;
    color: var(--ad-ink);
  }

  .fn-suggest-text small {
    font-size: 0.76rem;
    color: var(--ad-muted);
  }

  .fn-suggest-count {
    font-size: 0.8rem;
    color: var(--ad-muted);
    font-variant-numeric: tabular-nums;
  }

  .fn-select {
    height: 44px;
    padding: 0 0.75rem;
    border: 1px solid rgba(18, 20, 23, 0.14);
    border-radius: var(--radius-sm);
    background: #ffffff;
    font-size: 0.88rem;
    color: var(--ad-ink);
    outline: none;
  }

  .fn-search-btn {
    height: 44px;
    padding: 0 1.45rem;
    border: none;
    border-radius: var(--radius-sm);
    background: #0071b3;
    color: #ffffff;
    font-size: 0.92rem;
    font-weight: 600;
    cursor: pointer;
  }

  .fn-search-btn:hover {
    background: #005b92;
  }

  .fn-quick-row {
    margin-top: 1rem;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .fn-quick-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.9rem 1rem;
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 12px;
    box-shadow: var(--shadow-md);
    text-decoration: none;
  }

  .fn-quick-card:hover {
    box-shadow: var(--shadow-lg);
  }

  .fn-quick-card strong {
    display: block;
    font-size: 0.9rem;
    color: #0071b3;
  }

  .fn-quick-card span {
    display: block;
    margin-top: 0.15rem;
    font-size: 0.76rem;
    color: var(--ad-muted);
  }

  .fn-section {
    margin-bottom: 2.75rem;
  }

  .fn-sec-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.15rem;
    flex-wrap: wrap;
  }

  .fn-sec-head h2 {
    font-size: 1.45rem;
    margin: 0;
  }

  .fn-sec-meta {
    font-size: 0.86rem;
    color: var(--ad-muted);
  }

  .fn-featured-3col,
  .fn-grid,
  .fn-why-cards {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.35rem;
  }

  .fn-prop-card {
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: var(--shadow-md);
    display: flex;
    flex-direction: column;
  }

  .fn-prop-card:hover {
    box-shadow: var(--shadow-lg);
  }

  .fn-prop-media {
    position: relative;
    aspect-ratio: 16 / 10;
    background: var(--ad-fill);
    overflow: hidden;
    display: block;
  }

  .fn-prop-media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .fn-tag,
  .fn-cat {
    position: absolute;
    top: 10px;
    padding: 0.25rem 0.65rem;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: capitalize;
  }

  .fn-tag {
    left: 10px;
    background: rgba(18, 20, 23, 0.84);
    color: #ffffff;
  }

  .fn-cat {
    left: 82px;
    background: rgba(255, 255, 255, 0.92);
    color: var(--ad-ink);
  }

  .fn-heart {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 34px;
    height: 34px;
    border: none;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.94);
    color: #121417;
    display: grid;
    place-items: center;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  }

  .fn-heart.saved {
    color: #e11d48;
  }

  .fn-prop-info {
    padding: 1rem 1.1rem 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
  }

  .fn-prop-title {
    font-family: var(--ad-heading-font);
    font-size: 1rem;
    font-weight: 600;
    color: #0071b3;
    line-height: 1.3;
    text-decoration: none;
  }

  .fn-prop-title:hover {
    text-decoration: underline;
  }

  .fn-prop-loc {
    margin: 0;
    font-size: 0.84rem;
    color: var(--ad-muted);
  }

  .fn-prop-price {
    margin: 0.25rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: 1.12rem;
    font-weight: 600;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .fn-kk {
    font-size: 0.78rem;
    font-weight: 400;
    color: var(--ad-muted);
  }

  .fn-prop-specs {
    margin: 0.25rem 0 0;
    font-size: 0.8rem;
    color: var(--ad-muted);
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    font-variant-numeric: tabular-nums;
  }

  .fn-prop-agent {
    margin-top: 0.55rem;
    padding-top: 0.55rem;
    border-top: 1px dashed var(--ad-line);
    font-size: 0.8rem;
    font-weight: 500;
    color: #0071b3;
    text-decoration: none;
  }

  .fn-prop-agent:hover {
    text-decoration: underline;
  }

  .fn-help-card {
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 14px;
    padding: 1.25rem;
    box-shadow: var(--shadow-md);
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .fn-help-card h3 {
    font-size: 1.25rem;
    margin: 0;
  }

  .fn-help-banner {
    background: linear-gradient(135deg, #e7f4fb 0%, #fff4dc 100%);
    border-radius: 10px;
    padding: 1.25rem 1.1rem;
  }

  .fn-help-lead {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: 1.1rem;
    line-height: 1.35;
    color: var(--ad-ink);
  }

  .fn-help-copy {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--ad-muted);
    flex: 1;
  }

  .fn-help-link {
    font-size: 0.9rem;
    font-weight: 600;
    color: #0071b3;
    text-decoration: none;
  }

  .fn-help-link:hover {
    text-decoration: underline;
  }

  .fn-empty {
    background: var(--ad-band);
    padding: 2.5rem 1.5rem;
    border-radius: var(--radius-xl);
    text-align: center;
  }

  .fn-agents-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .fn-agent-card {
    padding: 1rem 1.1rem;
    display: flex;
    align-items: center;
    gap: 0.95rem;
    text-decoration: none;
  }

  .fn-agent-avatar {
    width: 56px;
    height: 56px;
    border-radius: 999px;
    object-fit: cover;
    flex-shrink: 0;
  }

  .fn-agent-card h3 {
    font-size: 1rem;
    margin: 0;
    color: #0071b3;
  }

  .fn-agent-role {
    margin: 0.2rem 0 0;
    font-size: 0.84rem;
    color: var(--ad-text);
  }

  .fn-agent-meta {
    margin: 0.2rem 0 0;
    font-size: 0.8rem;
    color: var(--ad-muted);
  }

  .fn-why-card {
    padding: 1.35rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .fn-why-card h3 {
    margin: 0;
    font-size: 1.05rem;
  }

  .fn-why-card p {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  @media (max-width: 980px) {
    .fn-search-row {
      grid-template-columns: 1fr 1fr;
    }

    .fn-input-wrap,
    .fn-search-btn {
      grid-column: span 2;
    }

    .fn-quick-row {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .fn-featured-3col,
    .fn-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .fn-hero-wrap {
      margin-inline: calc(var(--gutter) * -1);
    }

    .fn-search-row,
    .fn-featured-3col,
    .fn-grid {
      grid-template-columns: 1fr;
    }

    .fn-input-wrap,
    .fn-search-btn {
      grid-column: span 1;
    }

    .fn-quick-row,
    .fn-agents-grid,
    .fn-why-cards {
      display: flex;
      flex-wrap: nowrap;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
      gap: 0.75rem;
      margin-inline: calc(var(--gutter, 1.25rem) * -1);
      padding: 0.25rem var(--gutter, 1.25rem) 0.75rem;
      scroll-padding-inline: var(--gutter, 1.25rem);
    }

    /* sits inside the hero, which already reaches the screen edges */
    .fn-hero-wrap .fn-quick-row {
      margin-inline: 0;
    }

    .fn-quick-row::-webkit-scrollbar,
    .fn-agents-grid::-webkit-scrollbar,
    .fn-why-cards::-webkit-scrollbar {
      display: none;
    }

    .fn-quick-card {
      flex: 0 0 78%;
      min-width: 248px;
      scroll-snap-align: start;
    }

    .fn-agent-card,
    .fn-why-card {
      flex: 0 0 82%;
      min-width: 264px;
      scroll-snap-align: start;
    }
  }
</style>
