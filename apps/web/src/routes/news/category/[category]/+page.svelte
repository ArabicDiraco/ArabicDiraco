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

<div class="container news-page">
  <header class="news-header">
    <a href="/news" class="back-link">&larr; All News</a>
    <h1 class="page-title">{categoryName}</h1>
    <p class="page-subtitle">Current affairs, investigations, and expert coverage in {categoryName}.</p>

    <!-- Category Nav Pills -->
    <nav class="category-pills" aria-label="News Categories">
      {#each categories as cat}
        <a
          href={cat.href}
          class="cat-pill"
          class:active={cat.href === `/news/${data.category}`}
        >
          {cat.name}
        </a>
      {/each}
    </nav>
  </header>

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

  .news-header {
    margin-bottom: 2.5rem;
    border-bottom: 1px solid var(--border-color);
    padding-bottom: 1.5rem;
  }

  .back-link {
    display: inline-block;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--accent);
    margin-bottom: 0.75rem;
  }

  .back-link:hover {
    text-decoration: underline;
  }

  .page-title {
    font-size: 2.5rem;
    font-weight: 900;
    letter-spacing: -0.03em;
    color: var(--text-primary);
  }

  .page-subtitle {
    font-size: 1.125rem;
    color: var(--text-secondary);
    margin-top: 0.5rem;
    margin-bottom: 1.5rem;
  }

  .category-pills {
    display: flex;
    gap: 0.5rem;
    overflow-x: auto;
    padding-bottom: 0.5rem;
    scrollbar-width: none;
  }

  .category-pills::-webkit-scrollbar {
    display: none;
  }

  .cat-pill {
    padding: 0.4rem 1rem;
    border-radius: var(--radius-full);
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--text-secondary);
    background: var(--bg-secondary);
    white-space: nowrap;
    transition: all 0.15s ease;
  }

  .cat-pill:hover {
    color: var(--text-primary);
    background: var(--bg-tertiary);
  }

  .cat-pill.active {
    background: var(--text-primary);
    color: var(--bg-primary);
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
