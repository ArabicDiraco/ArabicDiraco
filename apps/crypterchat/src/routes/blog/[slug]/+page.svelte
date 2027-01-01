<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }
</script>

<svelte:head>
  <title>{data.post.title} | CrypterChat Blog</title>
  <meta name="description" content={data.post.excerpt} />
</svelte:head>

<article class="container" style="padding-block: 3.5rem 5rem; max-width: 820px;">
  <div style="margin-bottom: 1.25rem; font-size: 13.5px;">
    <a href="/blog" style="color: #1a73e8; font-weight: 600;">← Back to Blog</a>
  </div>

  <div class="blog-tag">{data.post.tag}</div>
  <h1 style="font-size: clamp(2rem, 4vw, 2.75rem); font-weight: 800; line-height: 1.15; letter-spacing: -0.02em; margin-bottom: 14px;">
    {data.post.title}
  </h1>
  <div class="blog-meta" style="margin-bottom: 2rem; padding-bottom: 1.25rem; border-bottom: 1px solid var(--line);">
    <span>{data.post.author}</span>
    <span>·</span>
    <span>{formatDate(data.post.date)}</span>
  </div>

  <div class="cc-prose">
    {@html data.html}
  </div>

  {#if data.related.length > 0}
    <div style="margin-top: 3.5rem; padding-top: 2rem; border-top: 1px solid var(--line);">
      <p class="section-label">More from CrypterChat</p>
      <div style="display: grid; gap: 12px;">
        {#each data.related as item}
          <a href={`/blog/${item.slug}`} class="community-card" style="display: block;">
            <div class="blog-tag">{item.tag}</div>
            <div style="font-weight: 700; font-size: 16px;">{item.title}</div>
          </a>
        {/each}
      </div>
    </div>
  {/if}
</article>
