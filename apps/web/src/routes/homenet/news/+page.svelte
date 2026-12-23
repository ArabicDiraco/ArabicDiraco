<script lang="ts">
  import CoverStory from '$components/news/CoverStory.svelte';
  import SeoHead from '$components/common/SeoHead.svelte';

  export let data;
</script>

<SeoHead title="News about homes and property | HomeNet" description="What the news says about homes, rents, mortgages and property developers." />

<div class="news-page">
  <a class="news-back" href="/homenet">← Back to HomeNet</a>
  <h1>News about homes</h1>
  <p class="news-sub">
    Stories of the past week about homes, rents, mortgages and developers. For what homes in Dubai really sold for, see the
    <a href="/homenet/market">market figures</a>.
  </p>

  <div class="news-grid">
    {#each data.articles as item (item.id)}
      <article class="ad-card news-card">
        <img src={item.imageUrl || '/homenet/images/carousal1.jpg'} alt={item.title} loading="lazy" />
        <div class="news-body">
          <span class="ad-kicker">{item.category} · {item.author}</span>
          <h2>{item.title}</h2>
          <p class="news-summary">{item.summary}</p>
          {#if item.body}
            <p class="news-text">{item.body}</p>
          {/if}
        </div>
      </article>
    {/each}
    {#each data.stories as story (story.id)}<CoverStory article={story} size="sm" headingLevel={2} />{/each}
  </div>
  {#if data.articles.length + data.stories.length === 0}
    <p class="news-sub">No stories about homes this week. <a href="/news">Read the other news</a>.</p>
  {/if}
</div>

<style>
  .news-page {
    padding: 2rem var(--gutter) 3rem;
  }

  .news-back {
    display: inline-block;
    font-size: 0.88rem;
    color: var(--ad-muted);
    margin-bottom: 1rem;
  }

  .news-page h1 {
    margin-top: 0.35rem;
    font-size: clamp(1.85rem, 3.4vw, 2.5rem);
  }

  .news-sub {
    margin: 0.6rem 0 2rem;
    color: var(--ad-muted);
    max-width: 62ch;
  }

  .news-sub a {
    color: var(--ad-palm);
    font-weight: 600;
  }

  .news-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
    gap: 2rem 1.5rem;
  }

  .news-card {
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .news-card img {
    width: 100%;
    aspect-ratio: 16 / 9;
    object-fit: cover;
  }

  .news-body {
    padding: 1.35rem;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .news-body h2 {
    font-size: 1.2rem;
    line-height: 1.3;
  }

  .news-summary {
    margin: 0;
    font-weight: 500;
    color: var(--ad-text);
    line-height: 1.5;
  }

  .news-text {
    margin: 0;
    font-size: 0.9rem;
    color: var(--ad-muted);
    line-height: 1.6;
    white-space: pre-line;
  }

</style>
