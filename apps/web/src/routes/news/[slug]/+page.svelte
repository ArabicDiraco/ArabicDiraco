<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import LikeButton from '$components/social/LikeButton.svelte';
  import SaveButton from '$components/social/SaveButton.svelte';
  import ShareButton from '$components/social/ShareButton.svelte';
  import CommentSection from '$components/social/CommentSection.svelte';
  import ArticleCard from '$components/news/ArticleCard.svelte';

  export let data;

  $: article = data.article;
  $: schema = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    'headline': article.title,
    'description': article.summary || article.title,
    'image': article.coverImageUrl ? [article.coverImageUrl] : [],
    'datePublished': article.publishedAtUtc,
    'dateModified': article.updatedAtUtc || article.publishedAtUtc,
    'author': article.author ? {
      '@type': 'Person',
      'name': article.author.displayName,
      'url': `https://diraco.com/creators/${article.author.username}`
    } : {
      '@type': 'Organization',
      'name': 'Arabic Diraco Newsroom'
    },
    'publisher': {
      '@type': 'Organization',
      'name': 'Arabic Diraco',
      'logo': {
        '@type': 'ImageObject',
        'url': 'https://diraco.com/favicon.svg'
      }
    },
    'mainEntityOfPage': {
      '@type': 'WebPage',
      '@id': `https://diraco.com/news/${article.slug}`
    }
  };

  function formatDate(d: string): string {
    if (!d) return '';
    return new Date(d).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }
</script>

<SeoHead
  title="{article.title} — Arabic Diraco News"
  description={article.summary || article.title}
  image={article.coverImageUrl}
  type="article"
  publishedTime={article.publishedAtUtc}
  modifiedTime={article.updatedAtUtc}
  author={article.author?.displayName}
  section={article.category?.name}
  tags={article.tags}
  {schema}
/>

<article class="article-container container" itemscope itemtype="https://schema.org/NewsArticle">
  <!-- Breadcrumbs -->
  <nav class="breadcrumbs" aria-label="Breadcrumb">
    <a href="/">Home</a>
    <span class="sep">/</span>
    <a href="/news">News</a>
    {#if article.category}
      <span class="sep">/</span>
      <a href="/news/category/{article.category.slug}">{article.category.name}</a>
    {/if}
  </nav>

  <!-- Article Header -->
  <header class="article-header">
    {#if article.category}
      <a href="/news/category/{article.category.slug}" class="category-badge">
        {article.category.name}
      </a>
    {/if}

    <h1 class="article-title" itemprop="headline">{article.title}</h1>

    {#if article.summary}
      <p class="article-deck" itemprop="description">{article.summary}</p>
    {/if}

    <!-- Byline & Meta -->
    <div class="byline-wrapper">
      <div class="author-info">
        {#if article.author}
          <div class="author-avatar">
            {#if article.author.avatarUrl}
              <img src={article.author.avatarUrl} alt="" class="avatar-img" />
            {:else}
              <div class="avatar-fallback">{article.author.displayName[0]}</div>
            {/if}
          </div>
          <div>
            <a href="/creators/{article.author.username}" class="author-name" itemprop="author">
              {article.author.displayName}
            </a>
            <div class="publish-date">
              <time datetime={article.publishedAtUtc} itemprop="datePublished">
                {formatDate(article.publishedAtUtc)}
              </time>
              {#if article.readingTimeMinutes}
                <span>• {article.readingTimeMinutes} min read</span>
              {/if}
            </div>
          </div>
        {:else}
          <div>
            <span class="author-name">Arabic Diraco Newsroom</span>
            <div class="publish-date">
              <time datetime={article.publishedAtUtc} itemprop="datePublished">
                {formatDate(article.publishedAtUtc)}
              </time>
            </div>
          </div>
        {/if}
      </div>

      <!-- Social Interaction Bar -->
      <div class="social-bar">
        <LikeButton
          contentId={article.id}
          contentType="Article"
          count={article.likeCount || 0}
          isLiked={article.isLiked || false}
        />
        <SaveButton
          contentId={article.id}
          contentType="Article"
          isSaved={article.isSaved || false}
        />
        <ShareButton
          title={article.title}
          url="https://diraco.com/news/{article.slug}"
        />
      </div>
    </div>
  </header>

  <!-- Featured Image -->
  {#if article.coverImageUrl}
    <figure class="featured-figure">
      <img
        src={article.coverImageUrl}
        alt={article.title}
        class="featured-img"
        itemprop="image"
      />
      {#if article.coverImageCaption}
        <figcaption class="figure-caption">{article.coverImageCaption}</figcaption>
      {/if}
    </figure>
  {/if}

  <!-- Article Body -->
  <div class="article-content" itemprop="articleBody">
    {#if article.bodyHtml}
      {@html article.bodyHtml}
    {:else if article.bodyMarkdown}
      <div class="prose-text">{article.bodyMarkdown}</div>
    {:else if article.content}
      <div class="prose-text">{article.content}</div>
    {/if}
  </div>

  <!-- Tags -->
  {#if article.tags && article.tags.length > 0}
    <div class="tags-section">
      <span class="tags-label">Topics:</span>
      <div class="tags-list">
        {#each article.tags as tag}
          <a href="/news?tag={encodeURIComponent(tag)}" class="tag-pill">#{tag}</a>
        {/each}
      </div>
    </div>
  {/if}

  <!-- Comments -->
  <CommentSection
    contentId={article.id}
    contentType="Article"
    comments={data.comments}
  />

  <!-- Related Stories -->
  {#if data.relatedArticles && data.relatedArticles.length > 0}
    <section class="related-section" aria-labelledby="related-heading">
      <h2 id="related-heading" class="related-title">Related Stories</h2>
      <div class="related-grid">
        {#each data.relatedArticles as item}
          <ArticleCard article={item} />
        {/each}
      </div>
    </section>
  {/if}
</article>

<style>
  .article-container {
    max-width: 840px;
    padding-top: 1.5rem;
    padding-bottom: 5rem;
  }

  .breadcrumbs {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.8125rem;
    color: var(--text-muted);
    margin-bottom: 1.5rem;
  }

  .breadcrumbs a:hover {
    color: var(--accent);
  }

  .sep {
    color: var(--border-color);
  }

  .article-header {
    margin-bottom: 2rem;
  }

  .category-badge {
    display: inline-block;
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--accent);
    margin-bottom: 0.75rem;
  }

  .article-title {
    font-size: 2.5rem;
    font-weight: 900;
    line-height: 1.15;
    letter-spacing: -0.03em;
    color: var(--text-primary);
    margin-bottom: 1rem;
  }

  @media (min-width: 768px) {
    .article-title {
      font-size: 3rem;
    }
  }

  .article-deck {
    font-size: 1.25rem;
    line-height: 1.5;
    color: var(--text-secondary);
    margin-bottom: 1.75rem;
  }

  .byline-wrapper {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 1rem;
    padding: 1.25rem 0;
    border-top: 1px solid var(--border-subtle);
    border-bottom: 1px solid var(--border-subtle);
  }

  .author-info {
    display: flex;
    align-items: center;
    gap: 0.85rem;
  }

  .author-avatar {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    overflow: hidden;
  }

  .avatar-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .avatar-fallback {
    width: 100%;
    height: 100%;
    background: var(--bg-secondary);
    color: var(--text-primary);
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.1rem;
  }

  .author-name {
    font-weight: 700;
    font-size: 0.9375rem;
    color: var(--text-primary);
  }

  .author-name:hover {
    color: var(--accent);
  }

  .publish-date {
    font-size: 0.8125rem;
    color: var(--text-muted);
    margin-top: 0.15rem;
  }

  .social-bar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .featured-figure {
    margin: 2rem 0;
  }

  .featured-img {
    width: 100%;
    border-radius: var(--radius-xl);
    max-height: 520px;
    object-fit: cover;
  }

  .figure-caption {
    margin-top: 0.5rem;
    font-size: 0.8125rem;
    color: var(--text-muted);
    text-align: center;
  }

  .article-content {
    font-size: 1.125rem;
    line-height: 1.8;
    color: var(--text-primary);
    margin: 2.5rem 0;
  }

  .article-content :global(p) {
    margin-bottom: 1.5rem;
  }

  .article-content :global(h2) {
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    margin: 2.5rem 0 1rem;
  }

  .article-content :global(h3) {
    font-size: 1.35rem;
    font-weight: 700;
    margin: 2rem 0 0.75rem;
  }

  .article-content :global(blockquote) {
    border-left: 4px solid var(--accent);
    padding-left: 1.25rem;
    margin: 2rem 0;
    font-style: italic;
    color: var(--text-secondary);
    font-size: 1.25rem;
  }

  .article-content :global(img) {
    max-width: 100%;
    border-radius: var(--radius-lg);
    margin: 2rem 0;
  }

  .prose-text {
    white-space: pre-line;
  }

  .tags-section {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin: 2.5rem 0;
    padding-top: 1.5rem;
    border-top: 1px solid var(--border-subtle);
  }

  .tags-label {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--text-muted);
  }

  .tags-list {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .tag-pill {
    padding: 0.3rem 0.75rem;
    background: var(--bg-secondary);
    color: var(--text-secondary);
    border-radius: var(--radius-full);
    font-size: 0.8125rem;
    font-weight: 500;
  }

  .tag-pill:hover {
    background: var(--bg-tertiary);
    color: var(--text-primary);
  }

  .related-section {
    margin-top: 4rem;
    padding-top: 2.5rem;
    border-top: 1px solid var(--border-color);
  }

  .related-title {
    font-size: 1.5rem;
    font-weight: 800;
    color: var(--text-primary);
    margin-bottom: 1.5rem;
  }

  .related-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
    gap: 1.5rem;
  }
</style>
