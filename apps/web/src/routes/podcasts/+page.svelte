<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import MediaCard from '$components/media/MediaCard.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';

  export let data;

  const categories = [
    { name: 'All Shows', href: '/podcasts' },
    { name: 'News & Politics', href: '/podcasts?category=News' },
    { name: 'Technology', href: '/podcasts?category=Technology' },
    { name: 'Business & Finance', href: '/podcasts?category=Business' },
    { name: 'Culture & Arts', href: '/podcasts?category=Culture' },
    { name: 'Science & Nature', href: '/podcasts?category=Science' }
  ];

  $: totalPages = Math.ceil(data.totalCount / data.pageSize);
</script>

<SeoHead
  title="Podcasts & Spoken Word — Arabic Diraco"
  description="Immersive audio storytelling, investigative series, daily briefs, and deep-dive discussions from leading creators."
/>

<div class="ad-band">
  <div class="ad-band-inner">
    <h1 class="ad-title">Podcasts & Shows</h1>
    <p class="ad-subtitle">Deep discussions, narrative audio journalism, and daily insight from global thinkers.</p>

    <!-- Category Filter Pills -->
    <nav class="ad-chips" aria-label="Podcast Categories">
      {#each categories as cat}
        <a
          href={cat.href}
          class="ad-chip"
          class:active={(!data.selectedCategory && cat.href === '/podcasts') || (data.selectedCategory && cat.href.includes(data.selectedCategory))}
        >
          {cat.name}
        </a>
      {/each}
    </nav>
  </div>
</div>

<div class="container podcasts-page">

  {#if data.podcasts && data.podcasts.length > 0}
    <div class="shows-grid">
      {#each data.podcasts as podcast}
        <MediaCard
          id={podcast.id}
          title={podcast.title}
          creator={podcast.authorName || podcast.creator?.displayName || 'Arabic Diraco Podcast'}
          artworkUrl={podcast.coverImageUrl}
          type="podcast"
          href="/podcasts/{podcast.slug}"
          badge={podcast.category}
        />
      {/each}
    </div>

    <!-- Pagination -->
    {#if totalPages > 1}
      <nav class="pagination" aria-label="Podcast pages">
        {#if data.currentPage > 1}
          <a href="/podcasts?page={data.currentPage - 1}{data.selectedCategory ? `&category=${data.selectedCategory}` : ''}" class="page-btn">Previous</a>
        {/if}

        <span class="page-info">Page {data.currentPage} of {totalPages}</span>

        {#if data.currentPage < totalPages}
          <a href="/podcasts?page={data.currentPage + 1}{data.selectedCategory ? `&category=${data.selectedCategory}` : ''}" class="page-btn">Next</a>
        {/if}
      </nav>
    {/if}
  {:else}
    <EmptyState
      title="No Podcasts Found"
      description="There are currently no podcast shows found matching your filter."
    />
  {/if}
</div>

<style>
  .podcasts-page {
    padding-top: 2rem;
    padding-bottom: 4rem;
  }

  .shows-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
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
