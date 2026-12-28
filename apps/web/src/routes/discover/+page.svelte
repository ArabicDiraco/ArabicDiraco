<script lang="ts">
  import type { TrendingItem, UnifiedContentItem } from '@arabicdiraco/sdk';
  import SeoHead from '$components/common/SeoHead.svelte';
  import Sticker from '$components/common/Sticker.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import SectionShelf from '$components/home/SectionShelf.svelte';
  import TodayShelf from '$components/home/TodayShelf.svelte';
  import MeetingCard from '$components/meetings/MeetingCard.svelte';
  import StoryRow from '$components/news/StoryRow.svelte';
  import { itemHref, sectionHeading, sectionHref } from '$lib/home/sectionPresentation';
  import { shortDay } from '$lib/listen';

  export let data;

  const aed = (n: number) => `AED ${Math.round(n).toLocaleString('en-US')}`;

  /** What our own API sends: things people like, and what fits someone who is logged in. */
  $: lists = [
    ...(data.trending.length ? [{ title: 'Popular now', href: '', items: data.trending as (TrendingItem | UnifiedContentItem)[] }] : []),
    ...data.sections.filter((s) => !data.trending.length || sectionHeading(s) !== 'Popular now').map((s) => ({ title: sectionHeading(s), href: sectionHref(s), items: s.items.slice(0, 6) as (TrendingItem | UnifiedContentItem)[] }))
  ];
</script>

<SeoHead
  title="Discover — Arabic Diraco"
  description="Something new every day: a book, a podcast, a radio station, the news, the price of gold and what is on in Dubai."
/>

<div class="au-page">
  <header class="au-hero">
    <div>
      <h1 class="au-hero-big">Discover</h1>
      <p class="lead">Something for today from every part of Diraco. Tomorrow it is something else.</p>
    </div>
  </header>

  <div class="first"><TodayShelf picks={data.picks} more={false} /></div>

  {#if data.gold || data.money || data.area}
    <section class="au-section" aria-labelledby="know-h">
      <div class="au-section-head"><h2 class="au-section-title" id="know-h">Good to know</h2></div>
      <div class="tiles">
        {#if data.gold}
          <a href="/markets/currencies">
            <span>A gram of gold, 24 karat</span>
            <strong>AED {data.gold}</strong>
            <span>The world market price. A shop adds its own costs.</span>
          </a>
        {/if}
        {#if data.money}
          <a href="/markets/currencies">
            <span>100 dirham is worth</span>
            <strong>{data.money.amount}</strong>
            <span>{data.money.name} ({data.money.code})</span>
          </a>
        {/if}
        {#if data.area}
          <a href="/homenet/market">
            <span>Homes in {data.area.name}</span>
            <strong>{aed(data.area.price)}</strong>
            <span>a square foot is what apartments sold for, and {aed(data.area.rent)} a year what they rent for.</span>
          </a>
        {/if}
      </div>
    </section>
  {/if}

  {#if data.stories.length}
    <section class="au-section" aria-labelledby="news-h">
      <div class="au-section-head">
        <h2 class="au-section-title" id="news-h">In the news</h2>
        <a class="au-see-all" href="/news">All news</a>
      </div>
      <ul class="au-list">{#each data.stories as article (article.id)}<StoryRow {article} />{/each}</ul>
    </section>
  {/if}

  {#if data.meetings.length}
    <section class="au-section" aria-labelledby="out-h">
      <div class="au-section-head">
        <h2 class="au-section-title" id="out-h">Soon in Dubai</h2>
        <a class="au-see-all" href="/meetings">All meetings</a>
      </div>
      <ul class="au-list">{#each data.meetings as m (m.slug)}<li><MeetingCard meeting={m} compact /></li>{/each}</ul>
    </section>
  {/if}

  {#each lists as list (list.title)}
    <section class="au-section">
      <div class="au-section-head">
        <h2 class="au-section-title">{list.title}</h2>
        {#if list.href && list.href !== '/discover'}<a class="au-see-all" href={list.href}>See all</a>{/if}
      </div>
      <ul class="au-list">
        {#each list.items as item (item.type + item.id)}
          <li class="au-row">
            <div class="au-row-art"><CoverArt title={item.title} image={item.imageUrl} showTitle={item.title.length < 25} size={180} /></div>
            <div class="au-row-main">
              <h3 class="au-row-title wrap" dir="auto"><a href={itemHref(item)}>{item.title}</a></h3>
              <p class="au-meta">
                <span>{item.creator?.displayName || item.creator?.username || 'Arabic Diraco'}</span>
                {#if item.publishedAtUtc}<span class="sep"></span><span>{shortDay(item.publishedAtUtc)}</span>{/if}
              </p>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/each}

  {#if data.sticker}
    <a class="sticker" href="/stickers">
      <Sticker name={data.sticker.name} size="clamp(6.5rem, 20vw, 9rem)" lazy />
      <span>
        <span class="ad-kicker">Sticker of the day</span>
        <strong>{data.sticker.label}</strong>
        <span lang="ar" dir="rtl">{data.sticker.ar}</span>
        <span class="hint">Save it as a picture and send it to someone.</span>
      </span>
    </a>
  {/if}

  <SectionShelf />
</div>

<style>
  .lead {
    max-width: 34rem;
    margin: 0.75rem 0 0;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .first :global(.au-section) {
    margin-top: 0;
  }

  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    gap: 1rem;
  }

  .tiles a {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    padding: 1.5rem;
    border-radius: var(--radius-lg);
    background: var(--ad-band);
    color: inherit;
    text-decoration: none;
    transition: background 0.15s ease;
  }

  .tiles a:hover {
    background: var(--ad-fill-hover);
  }

  .tiles span {
    font-size: 0.9375rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .tiles strong {
    font-family: var(--ad-heading-font);
    font-size: 1.875rem;
    font-weight: 800;
    line-height: 1.15;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
    color: var(--ad-ink);
  }

  .sticker {
    display: flex;
    align-items: center;
    gap: 2rem;
    margin-top: 3rem;
    padding: 1.75rem 2.25rem;
    border-radius: var(--radius-lg);
    background: var(--ad-band);
    color: inherit;
    text-decoration: none;
    transition: background 0.15s ease;
  }

  .sticker:hover {
    background: var(--ad-fill-hover);
  }

  .sticker > span {
    display: grid;
    justify-items: start;
    gap: 0.25rem;
    min-width: 0;
  }

  .sticker .ad-kicker {
    margin: 0;
  }

  .sticker strong {
    font-family: var(--ad-heading-font);
    font-size: 1.5rem;
    font-weight: 800;
    line-height: 1.2;
    color: var(--ad-ink);
  }

  .hint {
    font-size: 0.9375rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  @media (max-width: 640px) {
    .tiles {
      gap: 0.75rem;
    }

    .tiles a {
      padding: 1.25rem;
    }

    .sticker {
      gap: 1.25rem;
      margin-inline: -1.25rem;
      padding: 1.25rem;
      border-radius: 0;
    }
  }
</style>
