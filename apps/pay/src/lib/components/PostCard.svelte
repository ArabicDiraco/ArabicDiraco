<script lang="ts">
  import { formatDate } from '$lib/payment';
  import type { BlogPost } from '$lib/server/blog';

  /** One blog post as a card: cover picture (or a plain ink panel), title, summary, date. */
  export let post: BlogPost;
  export let dark = false;
</script>

<a href="/blog/{post.slug}" class="post">
  <div class="cover" class:dark aria-hidden="true">
    {#if post.coverImageUrl}
      <img src={post.coverImageUrl} alt="" loading="lazy" />
    {:else}
      <span class="ring r1"></span><span class="ring r2"></span>
      <img class="mark" src="/brand/arabic-diraco-logo.svg" alt="" />
    {/if}
  </div>
  <h3>{post.title}</h3>
  {#if post.summary}<p>{post.summary}</p>{/if}
  {#if post.publishedAtUtc}
    <span class="meta">{formatDate(post.publishedAtUtc).replace(/,.*$/, '')}{#if post.readingTimeMinutes} · {post.readingTimeMinutes} min read{/if}</span>
  {/if}
</a>

<style>
  .post {
    display: block;
    color: inherit;
    text-decoration: none;
  }

  .cover {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 2.4 / 1;
    border-radius: var(--radius-xl);
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    overflow: hidden;
    transition: border-color 0.2s ease;
  }

  .cover.dark {
    background: var(--ad-ink);
    border-color: var(--ad-ink);
  }

  .cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .cover img.mark {
    position: relative;
    width: auto;
    height: 2.5rem;
    object-fit: contain;
  }

  .cover.dark img.mark {
    filter: brightness(0) invert(1);
  }

  .ring {
    position: absolute;
    border-radius: 50%;
    border: 1px dashed var(--ad-muted);
    opacity: 0.35;
  }

  .r1 { width: 70%; aspect-ratio: 1; }
  .r2 { width: 45%; aspect-ratio: 1; }

  .post:hover .cover {
    border-color: var(--ad-border-strong);
  }

  .post:hover h3 {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .post:focus-visible {
    outline: none;
  }

  .post:focus-visible .cover {
    outline: 2px solid var(--ad-ink); outline-offset: 2px;
  }

  h3 {
    margin: 1.5rem 0 0.75rem;
    font-size: 1.375rem;
    line-height: 1.2;
  }

  p {
    margin: 0;
    color: var(--ad-muted);
    font-size: 0.9375rem;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .meta {
    display: block;
    margin-top: 0.75rem;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  @media (max-width: 640px) {
    h3 {
      font-size: 1.1875rem;
    }
  }
</style>
