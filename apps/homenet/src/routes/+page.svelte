<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { count, href, lang, t } from '$lib/i18n/stores';
  import CmsBlocks from '$lib/components/CmsBlocks.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import { formatPrice, placeName, type HomeNetProperty } from '$lib/types';
  import { localizeHref, normalizeSearch } from '$lib/i18n';
  import { fits, HOME_ORDERS, inOrder, understood, type HomeOrder } from '$lib/search';
  import { reveal } from '$lib/actions/reveal';
  import Sticker from '$lib/components/Sticker.svelte';
  import PropertyCard from '$lib/components/PropertyCard.svelte';
  import { toggleSaved } from '$lib/favorites';
  import Icon from '$lib/components/Icon.svelte';
  import { CARD_TEXTS, pickText } from '$lib/siteSettings';
  import { BANNERS, SEARCH_TABS, styleVars, type SearchTab } from '$lib/homeStyle';
  import dubaiSvg from '$lib/assets/hero-dubai.svg?raw';
  import neighborhoodSvg from '$lib/assets/hero-neighborhood.svg?raw';
  import { dubaiSky } from '$lib/dubaiSky';
  import { savedSearchHref } from '$lib/savedSearch';

  export let data;

  /** The Dubai banner follows the clock in Dubai; `?time=21:00` previews another time. */
  let now = new Date();
  onMount(() => {
    now = new Date();
    const timer = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(timer);
  });
  $: sky = style.banner === 'dubai' ? dubaiSky(now, $page.url.searchParams.get('time')) : undefined;

  $: cmsPage = data.cmsHome?.page ?? null;

  $: style = data.homeStyle;
  $: banner = style.banner === 'custom' ? { src: data.settings.bannerImage } : BANNERS[style.banner];
  $: title = style.title || pickText(data.settings.title, $lang);
  $: cards = data.settings.cards
    .filter((card) => card.on)
    .map((card) => {
      const own = CARD_TEXTS[card.id];
      const ownText =
        card.id === 'advisors' ? $count('specialist', data.agents.length) : own?.text ? $t(own.text) : '';
      return {
        ...card,
        title: pickText(card.title, $lang, own && $t(own.title, { n: favs.size })).replace('{n}', String(favs.size)),
        text: pickText(card.text, $lang, ownText),
        href: card.href.startsWith('/') ? $href(card.href) : card.href
      };
    });
  /** Drawn banners are placed inline, so they are sharp at every size and their parts can move. */
  $: drawing = { dubai: dubaiSvg, neighborhood: neighborhoodSvg }[style.banner as string];

  let activeTab: SearchTab = 'all';
  let query = '';
  let city = 'all';
  let minPrice = 0;
  let maxPrice = 0;
  let minBeds = 0;
  let searchSaved = false;
  let lastFilterKey = '';

  $: filterKey = `${data.initialFilter.purpose}|${data.initialFilter.category}|${data.initialFilter.city}|${data.initialFilter.q}|${data.initialFilter.beds}|${data.initialFilter.minPrice}|${data.initialFilter.maxPrice}`;
  $: if (filterKey !== lastFilterKey) {
    lastFilterKey = filterKey;
    const { q, beds, minPrice: min, maxPrice: max } = data.initialFilter;
    const hasFilter = !!(q || beds || min || max || data.initialFilter.city !== 'all');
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
                : hasFilter
                  ? 'all'
                  : style.tab;
    query = data.initialFilter.q || '';
    city = data.initialFilter.city || 'all';
    minBeds = beds;
    minPrice = min;
    maxPrice = max;
    searchSaved = false;
  }
  let showSuggest = false;
  let favs = new Set<string>(data.favoriteIds ?? []);

  const TABS = Object.entries(SEARCH_TABS) as [SearchTab, string][];

  const MIN_PRICES = [
    0, 150000, 500000, 2000000, 5000000, 10000000
  ];

  const MAX_PRICES = [
    0, 350000, 1500000, 5000000, 15000000, 25000000
  ];

  $: allProps = data.properties as HomeNetProperty[];
  $: needle = normalizeSearch(query);

  interface SuggestionItem {
    title: string;
    sub: string;
    count?: number;
    kind: 'city' | 'neighborhood' | 'property';
    slug?: string;
  }

  function applySuggestion(s: SuggestionItem) {
    if (s.kind === 'property' && s.slug) {
      window.location.href = localizeHref($lang, `/properties/${s.slug}`);
      return;
    }
    query = s.title;
    city = s.kind === 'city' ? s.title : 'all';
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
      return [...districtCounts.entries()]
        .slice(0, 7)
        .map(
          ([name, count]): SuggestionItem => ({
            title: name,
            sub: $t('Dubai district'),
            count,
            kind: 'neighborhood'
          })
        );
    }

    const out: SuggestionItem[] = [];
    const seen = new Set<string>();

    for (const p of allProps) {
      if (p.neighborhood && normalizeSearch(p.neighborhood).includes(needle) && !seen.has(`n:${p.neighborhood}`)) {
        seen.add(`n:${p.neighborhood}`);
        const count = allProps.filter((x) => x.neighborhood === p.neighborhood).length;
        out.push({ title: p.neighborhood, sub: $t('Dubai district'), count, kind: 'neighborhood' });
      }
    }

    for (const p of allProps) {
      if (normalizeSearch(p.title).includes(needle) && out.length < 7) {
        out.push({
          title: p.title,
          sub: placeName(p, $lang),
          kind: 'property',
          slug: p.slug
        });
      }
    }

    return out.slice(0, 7);
  })();

  $: wanted = understood({ tab: activeTab, query, beds: minBeds, min: minPrice, max: maxPrice });
  $: filtered = allProps.filter((p) => (city === 'all' || p.cityNames?.includes(city)) && fits(wanted, p));

  /** Homes on the page at a time. */
  const STEP = 24;
  let order: HomeOrder | '' = '';
  let shown = STEP;
  $: listed = order ? inOrder(filtered, order) : filtered;
  // Another search starts at the top again.
  $: if (wanted || city || order) shown = STEP;

  $: featured = filtered.filter((p) => p.featured).slice(0, 2);

  $: anyFilter =
    activeTab !== 'all' || city !== 'all' || minBeds > 0 || minPrice > 0 || maxPrice > 0 || !!needle;
  $: searching = !!needle || minPrice > 0 || maxPrice > 0 || minBeds > 0;
  $: savedHomes = allProps.filter((p) => favs.has(p.id)).slice(0, 3);
  // A changed search can be saved again.
  $: if (activeTab || query || city || minBeds || minPrice || maxPrice) searchSaved = false;

  async function toggleFavorite(propertyId: string) {
    favs = await toggleSaved(favs, propertyId, !!data.member, (next) => (favs = next));
  }

  function resetFilters() {
    activeTab = 'all';
    city = 'all';
    minBeds = 0;
    minPrice = 0;
    maxPrice = 0;
    query = '';
  }

  async function saveSearch() {
    const label = [
      activeTab !== 'all' && $t(SEARCH_TABS[activeTab]),
      query.trim() || (city !== 'all' && city),
      minBeds > 0 && $t('{n}+ beds', { n: minBeds }),
      minPrice > 0 && $t('AED {n}+', { n: minPrice.toLocaleString('en-US') }),
      maxPrice > 0 && $t('Up to AED {n}', { n: maxPrice.toLocaleString('en-US') })
    ]
      .filter(Boolean)
      .join(' · ');
    const isPurpose = activeTab === 'buy' || activeTab === 'rent';
    const res = await fetch('/api/homenet/saved-searches', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        label,
        purpose: isPurpose ? activeTab : 'all',
        category: isPurpose ? 'all' : activeTab,
        city: city === 'all' ? '' : city,
        query: query.trim(),
        minBeds,
        minPrice,
        maxPrice
      })
    }).catch(() => null);
    if (!res?.ok) return;
    searchSaved = true;
    data.savedSearches = [(await res.json()).item, ...data.savedSearches];
  }

  function scrollToResults() {
    showSuggest = false;
    const el = document.getElementById('listings');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
</script>

<Seo
  title={cmsPage?.seoTitle || data.site?.defaultSeoTitle || $t('HomeNet (homenet.ae) | Dubai Real Estate')}
  description={cmsPage?.seoDescription ||
    cmsPage?.summary ||
    data.site?.defaultSeoDescription ||
    $t('Villas, apartments, houses and offices for sale and for rent in Dubai, with prices in AED. HomeNet checks every home.')}
  facts={{
    '@type': 'WebSite',
    name: 'HomeNet',
    alternateName: 'هوم نت',
    url: data.siteOrigin,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${data.siteOrigin}/${$lang}?q={search_term_string}`,
      'query-input': 'required name=search_term_string'
    }
  }}
/>

<svelte:window on:click={() => (showSuggest = false)} />

<!-- Illustrated Neighborhood Banner (full uncropped illustration) -->
<div class="hm-home" style={styleVars(style, data.settings.colors)}>
<section class="hm-hero-wrap">
  <div class="hn-container hm-hero-banner">
    {#if banner.src}
      <div class="hm-art-wrap" class:hm-art-wrap--photo={!drawing}>
        {#if drawing}
          <div class="hm-art" style={sky} role="img" aria-label={$t('HomeNet neighborhood residences')}>{@html drawing}</div>
        {:else}
          <img src={banner.src} alt={$t('HomeNet neighborhood residences')} class="hm-art" />
        {/if}
        {#if title}<h1 class="hm-hero-title">{title}</h1>{:else}<h1 class="hn-hidden">{$t('Homes for sale and for rent in Dubai')}</h1>{/if}
      </div>
    {:else if title}
      <h1 class="hm-hero-title hm-hero-title--plain">{title}</h1>
    {:else}
      <h1 class="hn-hidden">{$t('Homes for sale and for rent in Dubai')}</h1>
    {/if}
  </div>

  <!-- Amber Search Panel -->
  <div class="hn-container">
    <div class="hm-search-box" role="search">
      <div class="hm-tabs" role="tablist" aria-label={$t('Property search type')}>
        {#each TABS as [key, label]}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            class="hm-tab"
            class:active={activeTab === key}
            on:click={() => (activeTab = key)}
          >
            {$t(label)}
          </button>
        {/each}
      </div>

      <form class="hm-search-row" on:submit|preventDefault={scrollToResults}>
        <div class="hm-input-wrap" role="presentation" on:click|stopPropagation>
          <span class="hm-pin"><Icon name="pin" /></span>
          <input
            type="text"
            class="hm-field"
            bind:value={query}
            on:focus={() => (showSuggest = true)}
            placeholder={$t('Search Dubai district, villa, apartment or address…')}
            aria-label={$t('Search location or property')}
          />
          {#if query}
            <button
              type="button"
              class="hm-clear"
              aria-label={$t('Clear search')}
              on:click={() => {
                query = '';
                city = 'all';
              }}
            >×</button>
          {/if}

          {#if showSuggest && suggestions.length > 0}
            <div class="hm-suggest" role="listbox">
              {#each suggestions as s}
                <button type="button" class="hm-suggest-item" on:click={() => applySuggestion(s)}>
                  <Icon name="pin" />
                  <span class="hm-suggest-text">
                    <strong>{s.title}</strong>
                    <small>{s.sub}</small>
                  </span>
                  {#if s.count !== undefined}
                    <span class="hm-suggest-count">{s.count}</span>
                  {/if}
                </button>
              {/each}
            </div>
          {/if}
        </div>

        <select class="hm-select" bind:value={minBeds} aria-label={$t('Bedrooms')}>
          <option value={0}>{$t('Any beds')}</option>
          <option value={1}>{$t('{n}+ beds', { n: 1 })}</option>
          <option value={2}>{$t('{n}+ beds', { n: 2 })}</option>
          <option value={3}>{$t('{n}+ beds', { n: 3 })}</option>
          <option value={4}>{$t('{n}+ beds', { n: 4 })}</option>
        </select>

        <select class="hm-select" bind:value={minPrice} aria-label={$t('Minimum price')}>
          {#each MIN_PRICES as price}
            <option value={price}>{$t(price ? 'AED {n}+' : 'From AED {n}', { n: price.toLocaleString('en-US') })}</option>
          {/each}
        </select>

        <select class="hm-select" bind:value={maxPrice} aria-label={$t('Maximum price')}>
          {#each MAX_PRICES as price}
            <option value={price}>{price ? $t('Up to AED {n}', { n: price.toLocaleString('en-US') }) : $t('No maximum')}</option>
          {/each}
        </select>

        <button type="submit" class="hm-search-btn">{$t('Search')}</button>
      </form>
    </div>

    <!-- Quick Action Cards Row -->
    {#if style.shortcuts && cards.length}
    <div class="hm-quick-row">
      {#each cards as card (card.id)}
        <a href={card.href} class="hm-quick-card">
          <div>
            <strong>{card.title}</strong>
            {#if card.text}<span>{card.text}</span>{/if}
          </div>
          <div class="hm-quick-sticker">
            {#if card.image}<img class="hm-card-image" src={card.image} alt="" />{:else}<Sticker name={card.sticker} />{/if}
          </div>
        </a>
      {/each}
    </div>
    {/if}
  </div>
</section>

<div class="hn-container hm-body">
  {#if data.member}
    <div class="hm-mine">
      <span>{$t('Hello, {name}', { name: data.member.displayName })}</span>
      <a href={$href('/account/style')} class="hm-help-link">{$t('Style my home page ›')}</a>
    </div>
  {/if}

  {#each style.sections as section (section)}
    {#if section === 'saved' && data.member && !searching}
      <section class="hm-section">
        <div class="hm-sec-head">
          <h2>{$t('Your saved homes')}</h2>
          {#if savedHomes.length > 0}<a href={$href('/wishlist')} class="hm-help-link">{$t('View all ›')}</a>{/if}
        </div>
        {#if savedHomes.length > 0}
          <div class="hm-grid">
            {#each savedHomes as p (p.id)}
              <PropertyCard property={p} saved on:toggle={() => toggleFavorite(p.id)} />
            {/each}
          </div>
        {:else}
          <p class="hm-hint">{$t('Tap the heart on a home to keep it here.')}</p>
        {/if}
      </section>
    {:else if section === 'searches' && data.savedSearches.length > 0 && !searching}
      <section class="hm-section" use:reveal>
        <div class="hm-sec-head"><h2>{$t('Your saved searches')}</h2></div>
        <div class="hm-chips">
          {#each data.savedSearches as s (s.id)}
            <a class="ad-chip" href={$href(savedSearchHref(s))}>{s.label}</a>
          {/each}
        </div>
      </section>
    {:else if section === 'featured'}
    {#if featured.length > 0 && !searching}
    <section class="hm-section">
      <div class="hm-sec-head">
        <h2>{$t('Featured residences')}</h2>
        <span class="hm-sec-meta">{$t('Hand-picked by HomeNet')}</span>
      </div>

      <div class="hm-featured-3col">
        {#each featured as p (p.id)}
          <PropertyCard property={p} saved={favs.has(p.id)} showPriceNote on:toggle={() => toggleFavorite(p.id)} />
        {/each}

        <!-- "Have a question?" help panel -->
        <aside class="hm-help-card">
          <h3>{$t('Have a question?')}</h3>
          <div class="hm-help-banner">
            <p class="hm-help-lead">{$t('We guide you through every step of buying, leasing, or selling.')}</p>
          </div>
          <p class="hm-help-copy">
            {$t('Read how viewings, permits and the Golden Visa work, or send your question to our desk.')}
          </p>
          <a href={$href('/agents')} class="hm-help-link">{$t('Learn more ›')}</a>
        </aside>
      </div>
    </section>
  {/if}
    {:else if section === 'listings'}
  <!-- All Matching Listings -->
  <section id="listings" class="hm-section">
    <div class="hm-sec-head">
      <div>
        <h2>{$t('{properties} on HomeNet', { properties: $count('property', filtered.length) })}</h2>
        <span class="hm-sec-meta">{$t('Homes from HomeNet, its advisors and private sellers')}</span>
      </div>
      <div class="hm-filter-actions">
        {#if anyFilter}
          {#if data.member}
            <button type="button" class="ad-btn" disabled={searchSaved} on:click={saveSearch}>
              {$t(searchSaved ? 'Search saved' : 'Save this search')}
            </button>
          {/if}
          <button type="button" class="ad-btn ad-btn--outline" on:click={resetFilters}>{$t('Reset filters')}</button>
        {/if}
        {#if filtered.length > 1}
          <select class="ad-select hm-order" bind:value={order} aria-label={$t('Order of the homes')}>
            <option value="">{$t('Featured first')}</option>
            {#each Object.entries(HOME_ORDERS) as [key, label]}
              <option value={key}>{$t(label)}</option>
            {/each}
          </select>
        {/if}
      </div>
    </div>

    {#if filtered.length === 0}
      <div class="hm-empty">
        <h3>{$t('No properties match your current filters')}</h3>
        <p>{$t('Try widening your price range, switching Buy/Rent, or clearing the search term.')}</p>
      </div>
    {:else}
      <div class="hm-grid">
        {#each listed.slice(0, shown) as p (p.id)}
          <PropertyCard property={p} saved={favs.has(p.id)} showCategory on:toggle={() => toggleFavorite(p.id)} />
        {/each}
      </div>
      {#if listed.length > shown}
        <button type="button" class="ad-btn ad-btn--outline hm-more" on:click={() => (shown += STEP)}>{$t('Show more homes')}</button>
      {/if}
    {/if}
  </section>
    {:else if section === 'advisors'}
  <!-- Verified Advisors Strip -->
  {#if data.agents.length > 0}
    <section class="hm-section" use:reveal>
      <div class="hm-sec-head">
        <div>
          <h2>{$t('Verified HomeNet advisors')}</h2>
          <span class="hm-sec-meta">{$t('HomeNet checked their licence')}</span>
        </div>
        <a href={$href('/agents')} class="hm-help-link">{$t('View all advisors ›')}</a>
      </div>

      <div class="hm-agents-grid">
        {#each data.agents.slice(0, 4) as a (a.id)}
          <a href={$href(`/agents/${a.id}`)} class="ad-card hm-agent-card">
            <img src={a.avatarUrl || '/icons/user.png'} alt={a.name} class="hm-agent-avatar" />
            <div>
              <h3>{a.name}{#if a.example} <small class="hm-example">{$t('Example')}</small>{/if}</h3>
              <p class="hm-agent-role">{a.role}</p>
              <p class="hm-agent-meta">{a.city} · {$count('activeListing', a.listingsCount ?? 0)}</p>
            </div>
          </a>
        {/each}
      </div>
    </section>
  {/if}
    {/if}
  {/each}

  {#if cmsPage}
    <CmsBlocks site={data.site} sections={cmsPage.sections} collections={data.cmsHome?.collections ?? {}} />
  {/if}
</div>
</div>

<style>
  .hm-hero-wrap {
    background: #ffffff;
    padding-top: 0.75rem;
    padding-bottom: 1.5rem;
    border-bottom: 1px solid var(--ad-line);
  }

  .hm-hero-banner {
    display: flex;
    flex-direction: column;
  }

  .hm-art-wrap {
    width: 100%;
    overflow: hidden;
    position: relative;
    border-radius: var(--hn-radius) var(--hn-radius) 0 0;
    margin-bottom: calc(var(--hn-radius) * -1);
  }

  .hm-art {
    width: 100%;
    height: auto;
    display: block;
  }

  .hm-art :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }

  .hm-art-wrap--photo {
    height: clamp(200px, 34vw, 400px);
  }

  .hm-art-wrap--photo .hm-art {
    height: 100%;
    object-fit: cover;
  }

  .hm-hero-title {
    position: absolute;
    inset-inline: 0;
    bottom: 0;
    margin: 0;
    padding: 3.5rem 1.5rem 2rem;
    font-size: clamp(1.4rem, 4vw, 2.6rem);
    color: #ffffff;
    overflow-wrap: anywhere;
    background: linear-gradient(transparent, rgba(10, 14, 22, 0.72));
  }

  .hm-hero-title--plain {
    position: static;
    padding: 1.5rem 0 1.25rem;
    color: var(--ad-ink);
    background: none;
  }

  .hm-mine {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    margin-bottom: 1.75rem;
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .hm-order {
    width: auto;
    padding-block: 0.6rem;
    font-size: 0.86rem;
  }

  .hm-more {
    display: flex;
    margin: 1.75rem auto 0;
  }

  .hm-chips,
  .hm-filter-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .hm-hint {
    margin: 0;
    padding: 1.25rem;
    border-radius: var(--hn-radius);
    background: var(--ad-band);
    color: var(--ad-muted);
  }

  @media (prefers-reduced-motion: no-preference) {
    .hm-art-wrap {
      animation: hn-rise 700ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .hm-art-wrap--photo .hm-art {
      animation: hm-drift 16s ease-out both;
    }

    .hm-search-box {
      animation: hn-rise 700ms 120ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .hm-quick-card {
      animation: hn-rise 600ms 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }

    .hm-quick-card:nth-child(2) {
      animation-delay: 310ms;
    }

    .hm-quick-card:nth-child(3) {
      animation-delay: 380ms;
    }

    .hm-quick-card:nth-child(4) {
      animation-delay: 450ms;
    }

    .hm-suggest {
      animation: hn-rise 160ms ease-out both;
    }
  }

  @keyframes hm-drift {
    from {
      transform: scale(1.08);
    }
  }

  /* Amber Search Box */
  .hm-search-box {
    background: var(--hn-panel);
    border-radius: var(--hn-radius);
    padding: 0.9rem 1.1rem 1.15rem;
    box-shadow: 0 10px 28px rgba(16, 18, 24, 0.08);
    position: relative;
    z-index: 10;
  }

  .hm-tabs {
    display: flex;
    gap: 0.25rem;
    flex-wrap: wrap;
    margin-bottom: 0.75rem;
  }

  .hm-tab {
    border: none;
    background: transparent;
    color: #ffffff;
    font-family: var(--font-sans);
    font-size: 0.9rem;
    font-weight: 600;
    padding: 0.45rem 0.9rem;
    border-radius: 8px;
    cursor: pointer;
    transition: background 140ms ease, color 140ms ease;
  }

  .hm-tab:hover {
    background: rgba(255, 255, 255, 0.2);
  }

  .hm-tab.active {
    background: var(--hn-soft);
    color: #121417;
  }

  .hm-search-row {
    display: grid;
    grid-template-columns: 1.65fr 0.75fr 0.85fr 0.85fr auto;
    gap: 0.55rem;
    align-items: center;
  }

  .hm-input-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  .hm-pin {
    position: absolute;
    inset-inline-start: 0.8rem;
    color: var(--hn-action);
    pointer-events: none;
  }

  .hm-field {
    width: 100%;
    height: 44px;
    padding-block: 0;
    padding-inline: 2.35rem 2rem;
    border: 1px solid rgba(18, 20, 23, 0.14);
    border-radius: var(--radius-sm);
    background: #ffffff;
    font-size: 0.92rem;
    color: var(--ad-ink);
    outline: none;
  }

  .hm-field:focus {
    border-color: var(--hn-action);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--hn-action) 18%, transparent);
  }

  .hm-clear {
    position: absolute;
    inset-inline-end: 0.55rem;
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

  .hm-suggest {
    position: absolute;
    top: calc(100% + 4px);
    inset-inline-start: 0;
    inset-inline-end: 0;
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 10px;
    box-shadow: var(--shadow-lg);
    overflow: hidden;
    z-index: 30;
  }

  .hm-suggest-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.65rem 0.85rem;
    border: none;
    border-bottom: 1px solid var(--ad-line);
    background: #ffffff;
    text-align: start;
    cursor: pointer;
  }

  .hm-suggest-item:last-child {
    border-bottom: none;
  }

  .hm-suggest-item:hover {
    background: #f5f9fc;
  }

  .hm-suggest-text {
    display: flex;
    flex-direction: column;
    flex: 1;
  }

  .hm-suggest-text strong {
    font-size: 0.88rem;
    color: var(--ad-ink);
  }

  .hm-suggest-text small {
    font-size: 0.76rem;
    color: var(--ad-muted);
  }

  .hm-suggest-count {
    font-size: 0.8rem;
    color: var(--ad-muted);
    font-variant-numeric: tabular-nums;
  }

  .hm-select {
    height: 44px;
    padding: 0 0.75rem;
    border: 1px solid rgba(18, 20, 23, 0.14);
    border-radius: var(--radius-sm);
    background: #ffffff;
    font-size: 0.88rem;
    color: var(--ad-ink);
    outline: none;
  }

  .hm-search-btn {
    height: 44px;
    padding: 0 1.45rem;
    border: none;
    border-radius: var(--radius-sm);
    background: var(--hn-action);
    color: #ffffff;
    font-size: 0.92rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 140ms ease;
  }

  .hm-search-btn:hover {
    background: var(--hn-action-hover);
  }

  /* Quick Action Strip */
  .hm-quick-row {
    margin-top: 1rem;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .hm-quick-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.9rem 1rem;
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: var(--hn-radius);
    box-shadow: var(--shadow-md);
    transition: box-shadow 200ms ease, transform 200ms ease;
  }

  .hm-quick-card:hover {
    box-shadow: var(--shadow-lg);
    transform: translateY(-3px);
  }

  .hm-quick-card:hover .hm-quick-sticker {
    transform: scale(1.12) rotate(-7deg);
  }

  .hm-quick-card strong {
    display: block;
    font-size: 0.9rem;
    color: var(--hn-action);
  }

  .hm-quick-card span {
    display: block;
    margin-top: 0.15rem;
    font-size: 0.76rem;
    color: var(--ad-muted);
  }

  .hm-quick-sticker {
    flex-shrink: 0;
    transition: transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  /* Main Body */
  .hm-body {
    padding-top: 2.25rem;
    padding-bottom: 3rem;
  }

  .hm-section {
    margin-bottom: 3rem;
  }

  .hm-sec-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.15rem;
    flex-wrap: wrap;
  }

  .hm-sec-head h2 {
    font-size: 1.45rem;
  }

  .hm-sec-meta {
    font-size: 0.86rem;
    color: var(--ad-muted);
  }

  .hm-featured-3col,
  .hm-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.35rem;
  }

  /* "Have a question?" card */
  .hm-help-card {
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 14px;
    padding: 1.25rem;
    box-shadow: var(--shadow-md);
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .hm-help-card h3 {
    font-size: 1.25rem;
  }

  .hm-help-banner {
    background: linear-gradient(135deg, #e7f4fb 0%, var(--hn-soft) 100%);
    border-radius: 10px;
    padding: 1.25rem 1.1rem;
  }

  .hm-help-lead {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.1rem;
    line-height: 1.35;
    color: var(--ad-ink);
  }

  .hm-help-copy {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--ad-muted);
    flex: 1;
  }

  .hm-help-link {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--hn-action);
  }

  .hm-help-link:hover {
    text-decoration: underline;
  }

  .hm-empty {
    background: var(--ad-band);
    padding: 2.5rem 1.5rem;
    border-radius: var(--radius-xl);
    text-align: center;
  }

  .hm-empty p {
    margin: 0.45rem 0 0;
    color: var(--ad-muted);
  }

  .hm-agents-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .hm-agent-card {
    padding: 1rem 1.1rem;
    display: flex;
    align-items: center;
    gap: 0.95rem;
  }

  .hm-card-image {
    width: 52px;
    height: 52px;
    flex-shrink: 0;
    display: block;
    border-radius: 12px;
    object-fit: cover;
  }

  .hm-example {
    margin-inline-start: 0.4rem;
    padding: 0.15rem 0.5rem;
    border-radius: 999px;
    background: #ffe3ae;
    color: #14213a;
    font-family: var(--font-sans);
    font-size: 0.7rem;
    vertical-align: middle;
  }

  .hm-agent-avatar {
    width: 56px;
    height: 56px;
    border-radius: 999px;
    object-fit: cover;
    flex-shrink: 0;
  }

  .hm-agent-card h3 {
    font-size: 1rem;
    color: var(--hn-action);
  }

  .hm-agent-role {
    margin: 0.2rem 0 0;
    font-size: 0.84rem;
    color: var(--ad-text);
  }

  .hm-agent-meta {
    margin: 0.2rem 0 0;
    font-size: 0.8rem;
    color: var(--ad-muted);
  }

  @media (max-width: 980px) {
    .hm-search-row {
      grid-template-columns: 1fr 1fr;
    }

    .hm-input-wrap {
      grid-column: span 2;
    }

    .hm-search-btn {
      grid-column: span 2;
    }

    .hm-quick-row {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .hm-featured-3col,
    .hm-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .hm-search-row,
    .hm-featured-3col,
    .hm-grid {
      grid-template-columns: 1fr;
    }

    .hm-input-wrap,
    .hm-search-btn {
      grid-column: span 1;
    }

    /* Mobile horizontal swipe carousels for Quick Actions & Verified Advisors */
    .hm-quick-row,
    .hm-agents-grid {
      display: flex;
      flex-wrap: nowrap;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
      gap: 0.75rem;
      margin-inline: calc(var(--gutter) * -1);
      padding: 0.25rem var(--gutter) 0.75rem;
      scroll-padding-inline: var(--gutter);
    }

    .hm-quick-row::-webkit-scrollbar,
    .hm-agents-grid::-webkit-scrollbar {
      display: none;
    }

    .hm-quick-card {
      flex: 0 0 78%;
      min-width: 248px;
      scroll-snap-align: start;
    }

    .hm-agent-card {
      flex: 0 0 82%;
      min-width: 268px;
      scroll-snap-align: start;
    }
  }
</style>
