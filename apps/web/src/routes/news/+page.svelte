<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import BreakingTicker from '$components/news/BreakingTicker.svelte';
  import ArticleCard from '$components/news/ArticleCard.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';

  export let data;

  const categories = [
    { name: 'All News', href: '/news' },
    { name: 'World', href: '/news/category/world' },
    { name: 'Business', href: '/news/category/business' },
    { name: 'Technology', href: '/news/category/technology' },
    { name: 'Science', href: '/news/category/science' },
    { name: 'Culture', href: '/news/category/culture' },
    { name: 'Opinion', href: '/news/category/opinion' }
  ];

  $: totalPages = Math.ceil(data.totalCount / data.pageSize);
</script>

<SeoHead
  title="News & Editorial Reporting — Arabic Diraco"
  description="Independent global journalism, investigative reporting, deep analysis, and breaking world events."
/>

<div class="ad-band">
  <div class="ad-band-inner">
    <h1 class="ad-title">News & Editorial</h1>
    <p class="ad-subtitle">Fact-based, global reporting with uncompromising editorial standards.</p>

    <!-- Category Nav Pills -->
    <nav class="ad-chips" aria-label="News Categories">
      {#each categories as cat}
        <a
          href={cat.href}
          class="ad-chip"
          class:active={cat.href === '/news'}
        >
          {cat.name}
        </a>
      {/each}
    </nav>
  </div>
</div>

{#if data.breaking && data.breaking.length > 0}
  <BreakingTicker articles={data.breaking} />
{/if}

<div class="container news-page">

  {#if data.articles && data.articles.length > 0}
    <div class="articles-grid">
      {#each data.articles as article}
        <ArticleCard {article} />
      {/each}
    </div>

    <!-- Pagination -->
    {#if totalPages > 1}
      <nav class="pagination" aria-label="News pages">
        {#if data.currentPage > 1}
          <a href="/news?page={data.currentPage - 1}" class="page-btn">Previous</a>
        {/if}

        <span class="page-info">Page {data.currentPage} of {totalPages}</span>

        {#if data.currentPage < totalPages}
          <a href="/news?page={data.currentPage + 1}" class="page-btn">Next</a>
        {/if}
      </nav>
    {/if}
  {:else}
    <EmptyState
      title="No Articles Published"
      description="There are currently no news stories available in this view."
    />
  {/if}
</div>

<style>
  .news-page {
    padding-top: 2rem;
    padding-bottom: 4rem;
  }

  .articles-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 2rem;
  }

  .pagination {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 1rem;
    margin-top: 3.5rem;
    padding-top: 2rem;
    border-top: 1px solid var(--border-subtle);
  }

  .page-btn {
    padding: 0.5rem 1.25rem;
    border-radius: var(--radius-md);
    background: var(--bg-secondary);
    color: var(--text-primary);
    font-weight: 600;
    font-size: 0.875rem;
    transition: background 0.15s ease;
  }

  .page-btn:hover {
    background: var(--bg-tertiary);
  }

  .page-info {
    font-size: 0.875rem;
    color: var(--text-secondary);
  }
</style>
