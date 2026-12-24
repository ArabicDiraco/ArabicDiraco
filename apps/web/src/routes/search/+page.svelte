<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import AudioCard from '$components/audio/AudioCard.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import PlayRow from '$components/audio/PlayRow.svelte';
  import ShowCard from '$components/audio/ShowCard.svelte';
  import BookCard from '$components/books/BookCard.svelte';
  import SectionShelf from '$components/home/SectionShelf.svelte';
  import AssetMark from '$components/markets/AssetMark.svelte';
  import MeetingCard from '$components/meetings/MeetingCard.svelte';
  import StoryRow from '$components/news/StoryRow.svelte';
  import { episodeCover, episodeHref, episodeShow, episodeTrack, howLong, shortDay, stationHref, stationTrack } from '$lib/listen';
  import { formatPercent, formatPrice, trend } from '$lib/markets/format';
  import { EXAMPLES } from '$lib/search/types';
  import { channelHref } from '$lib/tv';

  export let data;

  const link = (kind = '') => `/search?q=${encodeURIComponent(data.query)}${kind ? `&type=${kind}` : ''}`;
  const homePrice = (price: number, currency: string, period: string) =>
    price.toLocaleString('en-US', { style: 'currency', currency: currency || 'AED', maximumFractionDigits: 0 }) +
    (period === 'month' ? ' a month' : period === 'year' ? ' a year' : '');
</script>

<SeoHead
  title={data.query ? `Search: “${data.query}” — Arabic Diraco` : 'Search — Arabic Diraco'}
  description="Search news, prices, homes, podcasts, radio, TV, books and meetings on Arabic Diraco."
  noIndex={true}
/>

<div class="au-page">
  <header class="head">
    <h1 class="au-hero-big">Search</h1>
    {#if data.query}
      <p class="lead">
        {#if data.groups.length || data.pages.length}Results for <strong dir="auto">“{data.query}”</strong>{:else}Nothing found for <strong dir="auto">“{data.query}”</strong>{/if}
      </p>
    {:else}
      <p class="lead">Type a word in the field at the top. For example:</p>
      <ul class="ad-chips examples">
        {#each EXAMPLES as word}<li><a class="ad-chip" href="/search?q={encodeURIComponent(word)}" dir="auto">{word}</a></li>{/each}
      </ul>
    {/if}
  </header>

  {#if data.kinds.length > 1}
    <nav class="ad-chips" aria-label="Show">
      <a class="ad-chip" class:active={!data.kind} aria-current={!data.kind ? 'true' : undefined} href={link()} data-sveltekit-noscroll>All</a>
      {#each data.kinds as k (k.kind)}
        <a class="ad-chip" class:active={data.kind === k.kind} aria-current={data.kind === k.kind ? 'true' : undefined} href={link(k.kind)} data-sveltekit-noscroll>
          {k.name}&nbsp;<span class="n">{k.count}</span>
        </a>
      {/each}
    </nav>
  {/if}

  {#if data.pages.length}
    <nav class="goto" aria-label="Pages about this">
      {#each data.pages as p (p.href)}
        <a href={p.href}>
          <strong>{p.label}</strong>
          <span>{p.hint}</span>
        </a>
      {/each}
    </nav>
  {/if}

  {#each data.groups as group (group.kind)}
    <section class="au-section" aria-labelledby="{group.kind}-h">
      <div class="au-section-head">
        <h2 class="au-section-title" id="{group.kind}-h">{group.name}</h2>
        {#if group.count > group.items.length}<a class="au-see-all" href={link(group.kind)}>See all {group.count}</a>{/if}
      </div>

      {#if group.kind === 'Market'}
        <ul class="au-list">
          {#each group.items as a (a.kind + a.id)}
            <li class="au-row">
              <AssetMark symbol={a.symbol} kind={a.kind} image={a.image} size={48} />
              <div class="au-row-main">
                <h3 class="au-row-title"><a href={a.href}>{a.name}</a></h3>
                <p class="au-meta"><span>{a.symbol}</span><span class="sep"></span><span>{a.kind === 'crypto' ? 'Coin' : 'Stock'}</span></p>
              </div>
              {#if a.price !== null}
                <p class="price"><strong>{formatPrice(a.price)}</strong>{#if a.changePercent !== null}<span class="mk-{trend(a.changePercent)}">{formatPercent(a.changePercent)}</span>{/if}</p>
              {/if}
            </li>
          {/each}
        </ul>
      {:else if group.kind === 'Article'}
        <ul class="au-list">{#each group.items as article (article.id)}<StoryRow {article} />{/each}</ul>
      {:else if group.kind === 'HomeNet'}
        <ul class="au-list">
          {#each group.items as h (h.id)}
            <li class="au-row">
              <div class="au-row-art"><CoverArt title={h.title} image={h.images[0]} showTitle={false} size={180} /></div>
              <div class="au-row-main">
                <h3 class="au-row-title wrap"><a href="/homenet/{h.slug}">{h.title}</a></h3>
                <p class="au-meta">
                  <span>{h.purpose === 'rent' ? 'For rent' : 'For sale'}</span><span class="sep"></span>
                  <span>{h.neighborhood || h.city}</span>
                  {#if h.bedrooms > 0}<span class="sep"></span><span>{h.bedrooms} {h.bedrooms === 1 ? 'bedroom' : 'bedrooms'}</span>{/if}
                </p>
                <p class="au-meta"><strong>{homePrice(h.price, h.currency, h.pricePeriod)}</strong></p>
              </div>
            </li>
          {/each}
        </ul>
      {:else if group.kind === 'Podcast'}
        <div class="covers" class:row={!data.kind}>{#each group.items as show (show.id)}<ShowCard {show} />{/each}</div>
      {:else if group.kind === 'Audio'}
        <div class="covers" class:row={!data.kind}>{#each group.items as track (track.id)}<AudioCard {track} />{/each}</div>
      {:else if group.kind === 'Book'}
        <div class="covers" class:row={!data.kind}>{#each group.items as book (book.id)}<BookCard {book} level={3} />{/each}</div>
      {:else if group.kind === 'PodcastEpisode'}
        <ul class="au-list">
          {#each group.items as e (e.id)}
            {@const show = episodeShow(e)}
            <PlayRow wrap title={e.title} href={episodeHref(e, show)} image={episodeCover(e, show)} by={show.title} details={[shortDay(e.publishedAtUtc), howLong(e.durationSeconds)]} track={episodeTrack(e, show)} />
          {/each}
        </ul>
      {:else if group.kind === 'Radio'}
        <ul class="au-list">
          {#each group.items as s (s.id)}
            <PlayRow title={s.name} href={stationHref(s)} image={s.logoUrl} details={[s.genre, s.country, s.language]} track={stationTrack(s)} />
          {/each}
        </ul>
      {:else if group.kind === 'TV'}
        <ul class="au-list">
          {#each group.items as c (c.slug)}
            <li class="au-row">
              <div class="au-row-art"><CoverArt title={c.name} size={180} /></div>
              <div class="au-row-main">
                <h3 class="au-row-title"><a href={channelHref(c)}>{c.name}</a></h3>
                <p class="au-meta"><span>Live, in {c.language}</span></p>
              </div>
            </li>
          {/each}
        </ul>
      {:else if group.kind === 'Meeting'}
        <ul class="au-list">{#each group.items as m (m.slug)}<li><MeetingCard meeting={m} compact /></li>{/each}</ul>
      {:else}
        <ul class="au-list">
          {#each group.items as c (c.id)}
            <li class="au-row">
              <div class="au-row-art"><CoverArt title={c.displayName} image={c.avatarUrl} round showTitle={false} size={180} /></div>
              <div class="au-row-main">
                <h3 class="au-row-title"><a href="/creators/{c.username}">{c.displayName}</a></h3>
                <p class="au-meta"><span>@{c.username}</span></p>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/each}

  {#if data.query && !data.groups.length && !data.pages.length}
    <EmptyState
      sticker="search"
      title="We don’t have that"
      description="Check the spelling, or try one word instead of more. You can also ask us."
      actionLabel="Ask us"
      actionHref="/support#write"
    />
  {/if}

  {#if !data.query || !data.groups.length}<SectionShelf />{/if}
</div>

<style>
  .head {
    margin-bottom: 1.75rem;
  }

  .lead {
    margin: 0.75rem 0 0;
    font-size: 1.0625rem;
    color: var(--ad-muted);
    overflow-wrap: anywhere;
  }

  .lead strong {
    color: var(--ad-ink);
  }

  .examples {
    margin-top: 1rem;
    margin-bottom: 0;
    padding-block: 0;
    list-style: none;
  }

  .n {
    font-variant-numeric: tabular-nums;
    opacity: 0.65;
  }

  .goto {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
    margin-top: 1.5rem;
  }

  .goto a {
    display: grid;
    gap: 0.125rem;
    align-content: center;
    padding: 0.875rem 1.125rem;
    border-radius: var(--radius-md);
    background: var(--ad-fill);
    color: var(--ad-ink);
    text-decoration: none;
  }

  .goto a:hover {
    background: var(--ad-fill-hover);
  }

  .goto span {
    font-size: 0.875rem;
    line-height: 1.4;
    color: var(--ad-muted);
  }

  .price {
    flex: none;
    display: grid;
    justify-items: end;
    margin: 0;
    font-size: 0.875rem;
    font-variant-numeric: tabular-nums;
  }

  .price strong {
    font-size: 1rem;
    color: var(--ad-ink);
  }

  .covers {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 2rem 1.5rem;
  }

  .covers.row {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  @media (max-width: 900px) {
    .covers.row {
      grid-template-columns: none;
      grid-auto-flow: column;
      grid-auto-columns: 9rem;
      gap: 1rem;
      margin: 0 calc(-1 * var(--gutter));
      padding: 0 var(--gutter) 0.5rem;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      scroll-padding-inline: var(--gutter);
      scrollbar-width: none;
    }

    .covers.row > :global(*) {
      scroll-snap-align: start;
    }

    .goto {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 640px) {
    .covers:not(.row) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1.5rem 1rem;
    }
  }
</style>
