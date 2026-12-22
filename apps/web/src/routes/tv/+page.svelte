<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import NewsThumb from '$components/news/NewsThumb.svelte';
  import { articleHref, articleImage, categoryName, shortDate, todayLine } from '$lib/news/articleView';

  export let data;
</script>

<SeoHead
  title="TV — Arabic Diraco"
  description="Live and recorded video on Arabic Diraco."
/>

<div class="au-page tv">
  <header class="au-hero">
    <div>
      <p class="tv-date">{todayLine()}</p>
      <h1 class="au-hero-big">TV</h1>
    </div>
  </header>

  <section class="tv-top" aria-labelledby="tv-now">
    <div class="tv-stage">
      <h2 class="sr-only" id="tv-now">Live now</h2>
      <EmptyState
        sticker="tv"
        title="No live broadcast right now"
        description="When we go live, the picture appears here."
        actionLabel="Listen to live radio"
        actionHref="/radio"
      />
    </div>

    {#if data.latest.length > 0}
      <aside aria-labelledby="tv-latest">
        <div class="au-section-head">
          <h2 class="au-section-title" id="tv-latest">Latest reports</h2>
          <a class="au-see-all" href="/news">See all</a>
        </div>
        <ul class="au-list one">
          {#each data.latest as a (a.id)}
            <li class="au-row">
              <div class="au-row-art"><CoverArt title={a.title} image={articleImage(a)} showTitle={false} /></div>
              <div class="au-row-main">
                <h3 class="au-row-title wrap"><a href={articleHref(a)}>{a.title}</a></h3>
                <p class="au-meta"><span>{categoryName(a) || 'News'}</span><span class="sep"></span><span>{shortDate(a.publishedAtUtc)}</span></p>
              </div>
            </li>
          {/each}
        </ul>
      </aside>
    {/if}
  </section>

  {#if data.featured.length > 0}
    <section class="au-section" aria-labelledby="tv-rec">
      <div class="au-section-head">
        <h2 class="au-section-title" id="tv-rec">Recommended</h2>
      </div>
      <ul class="au-strip">
        {#each data.featured as a (a.id)}
          <li><NewsThumb article={a} /></li>
        {/each}
      </ul>
    </section>
  {/if}
</div>

<style>
  .tv-date {
    margin: 0 0 0.375rem;
    font-size: 0.9375rem;
    font-weight: 500;
    color: var(--ad-muted);
  }

  .tv-top {
    display: grid;
    grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
    gap: 3rem;
    align-items: start;
  }

  .tv-stage {
    position: relative;
    min-width: 0;
  }

  @media (max-width: 960px) {
    .tv-top {
      grid-template-columns: minmax(0, 1fr);
      gap: 2.5rem;
    }
  }
</style>
