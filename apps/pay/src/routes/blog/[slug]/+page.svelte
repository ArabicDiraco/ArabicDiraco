<script lang="ts">
  import PostCard from '$lib/components/PostCard.svelte';
  import { formatDate } from '$lib/payment';
  import type { PageData } from './$types';

  export let data: PageData;
  $: post = data.post;
</script>

<svelte:head>
  <title>{post.title} — Diraco Pay</title>
  {#if post.summary}<meta name="description" content={post.summary} />{/if}
</svelte:head>

<div class="frame">
  <article>
    <header class="post-head">
      <a href="/blog" class="back"><span aria-hidden="true">‹</span> Blog</a>
      <h1>{post.title}</h1>
      {#if post.summary}<p class="lead">{post.summary}</p>{/if}
      <p class="meta">
        {#if post.authorName}{post.authorName} · {/if}{formatDate(post.publishedAtUtc).replace(/,.*$/, '')}{#if post.readingTimeMinutes} · {post.readingTimeMinutes} min read{/if}
      </p>
    </header>

    {#if post.coverImageUrl}
      <figure class="cover"><img src={post.coverImageUrl} alt="" /></figure>
    {/if}

    <div class="body">
      {#if post.bodyHtml}
        <!-- HTML from the news API, cleaned there, rendered the same way as on diraco.com -->
        {@html post.bodyHtml}
      {:else if post.bodyText}
        <div class="text">{post.bodyText}</div>
      {/if}
    </div>
  </article>

  {#if data.more.length}
    <section class="more" aria-labelledby="more-title">
      <h2 id="more-title">More from the blog</h2>
      <div class="posts">
        {#each data.more as p, i (p.slug)}
          <PostCard post={p} dark={i % 2 === 0} />
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .post-head {
    max-width: 46rem;
    margin: 0 auto;
    padding: 3.5rem var(--gutter) 2rem;
  }

  .back {
    display: inline-block;
    margin-bottom: 1.5rem;
    font-size: 0.9375rem;
    font-weight: 500;
    color: var(--ad-muted);
    text-decoration: none;
  }

  .back:hover {
    color: var(--ad-ink);
  }

  h1 {
    margin: 0;
    font-size: clamp(2.25rem, 4.4vw, 3.25rem);
    line-height: 1.05;
    letter-spacing: -0.03em;
  }

  .lead {
    margin: 1.25rem 0 0;
    font-size: 1.1875rem;
    color: var(--ad-text);
  }

  .meta {
    margin: 1.25rem 0 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .cover {
    max-width: 62rem;
    margin: 0 auto 2.5rem;
    padding: 0 var(--gutter);
  }

  .cover img {
    display: block;
    width: 100%;
    border-radius: var(--radius-xl);
  }

  .body {
    max-width: 46rem;
    margin: 0 auto;
    padding: 0 var(--gutter) 4rem;
    font-size: 1.0625rem;
    line-height: 1.7;
    color: var(--ad-text);
  }

  .body :global(h2),
  .body :global(h3) {
    margin: 2.25rem 0 0.75rem;
    line-height: 1.2;
    color: var(--ad-ink);
  }

  .body :global(p) {
    margin: 0 0 1.25rem;
  }

  .body :global(a) {
    color: var(--ad-ink);
    font-weight: 500;
  }

  .body :global(img) {
    max-width: 100%;
    height: auto;
    border-radius: var(--radius-lg);
  }

  .text {
    white-space: pre-line;
  }

  .more {
    padding: 3.5rem var(--gutter) 4.5rem;
    background: var(--ad-band);
    border-top: 1px solid var(--ad-line);
  }

  .more h2 {
    margin: 0 0 2rem;
    font-size: 1.75rem;
    letter-spacing: -0.02em;
  }

  .posts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 2.5rem 1.5rem;
  }

  @media (max-width: 900px) {
    .posts {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .post-head {
      padding-top: 2.5rem;
    }

    .cover {
      padding: 0;
    }

    .cover img {
      border-radius: 0;
    }
  }
</style>
