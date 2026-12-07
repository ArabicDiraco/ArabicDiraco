<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import ArticleCard from '$components/news/ArticleCard.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';

  export let data;

  const categories = [
    { name: 'All News', href: '/news' },
    { name: 'World', href: '/news/world' },
    { name: 'Business', href: '/news/business' },
    { name: 'Technology', href: '/news/technology' },
    { name: 'Science', href: '/news/science' },
    { name: 'Culture', href: '/news/culture' },
    { name: 'Opinion', href: '/news/opinion' }
  ];

  $: categoryName = data.category.charAt(0).toUpperCase() + data.category.slice(1);
  $: totalPages = Math.ceil(data.totalCount / data.pageSize);
</script>

<SeoHead
  title="{categoryName} News & Analysis — Arabic Diraco"
  description="The latest {categoryName} news, in-depth reports, investigative features, and editorial perspectives from Arabic Diraco."
/>

<div class="ad-band">
  <div class="ad-band-inner">
    <a href="/news" class="ad-back">&larr; All News</a>
    <h1 class="ad-title">{categoryName}</h1>
    <p class="ad-subtitle">Current affairs, investigations, and expert coverage in {categoryName}.</p>

    <!-- Category Nav Pills -->
    <nav class="ad-chips" aria-label="News Categories">
      {#each categories as cat}
        <a
          href={cat.href}
          class="ad-chip"
          class:active={cat.href === `/news/${data.category}`}
        >
          {cat.name}
        </a>
      {/each}
    </nav>
  </div>
</div>

<div class="container news-page">

  {#if data.articles && data.articles.length > 0}
    <div class="articles-grid">
      {#each data.articles as article}
        <ArticleCard {article} />
      {/each}
    </div>

    <!-- Pagination -->
    {#if totalPages > 1}
      <nav class="pagination" aria-label="{categoryName} pages">
        {#if data.currentPage > 1}
          <a href="/news/{data.category}?page={data.currentPage - 1}" class="page-btn">Previous</a>
        {/if}

        <span class="page-info">Page {data.currentPage} of {totalPages}</span>

        {#if data.currentPage < totalPages}
          <a href="/news/{data.category}?page={data.currentPage + 1}" class="page-btn">Next</a>
        {/if}
      </nav>
    {/if}
  {:else}
    <EmptyState
      title="No Articles in {categoryName}"
      description="There are currently no news stories published under this category."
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
