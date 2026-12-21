<script lang="ts">
  import PostCard from '$lib/components/PostCard.svelte';
  import type { PageData } from './$types';

  export let data: PageData;
</script>

<svelte:head>
  <title>Blog — Diraco Pay</title>
  <meta name="description" content="Guides and news about paying DIRACO invoices with Diraco Pay." />
</svelte:head>

<div class="frame">
  <section class="how-head blog-head">
    <h1>New to Diraco Pay? Learn the basics</h1>
    <p>Short guides on paying an invoice, part payments, currencies, receipts and the app, for first-time payers and regular ones.</p>
  </section>

  <section class="grid-wrap" aria-label="Blog posts">
    {#if data.posts.length}
      <div class="posts">
        {#each data.posts as post, i (post.slug)}
          <PostCard {post} dark={i % 2 === 0} />
        {/each}
      </div>
    {:else}
      <div class="card card--wide empty">
        <h2>No posts yet</h2>
        <p>New guides appear here as soon as they are published. Until then, the help page answers the most common questions.</p>
        <div class="actions"><a href="/help" class="btn">Read the help</a></div>
      </div>
    {/if}
  </section>
</div>

<style>
  .blog-head h1 {
    margin: 0;
    font-size: clamp(2.25rem, 4.4vw, 3.25rem);
    line-height: 1.05;
    letter-spacing: -0.03em;
  }

  .blog-head {
    background: var(--ad-band);
    border-bottom: 1px solid var(--ad-line);
  }

  .grid-wrap {
    padding: 3rem var(--gutter) 4.5rem;
    background: var(--ad-band);
  }

  .posts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 3rem 1.5rem;
  }

  .empty {
    text-align: center;
    padding-block: 2.5rem;
  }

  .empty h2 {
    margin: 0 0 0.5rem;
    font-size: 1.375rem;
  }

  .empty p {
    margin: 0 auto;
    max-width: 30rem;
    color: var(--ad-muted);
  }

  .empty .actions {
    justify-content: center;
  }

  @media (max-width: 900px) {
    .posts {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  @media (max-width: 640px) {
    .posts {
      grid-template-columns: 1fr;
      gap: 2.5rem;
    }
  }
</style>
