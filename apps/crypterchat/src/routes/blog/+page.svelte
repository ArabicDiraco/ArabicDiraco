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
  <title>Blog | CrypterChat</title>
  <meta name="description" content="Release notes, cryptography deep dives, and self-hosting tutorials from CrypterChat." />
</svelte:head>

<section class="blog-section">
  <div class="container">
    <p class="section-label">Engineering &amp; Releases</p>
    <h1 style="font-size: clamp(2rem, 3.5vw, 2.5rem); font-weight: 800; letter-spacing: -0.02em; margin-bottom: 12px;">
      CrypterChat Blog
    </h1>
    <p class="cc-muted" style="margin-bottom: 36px; max-width: 56ch;">
      Protocol updates, encryption engineering notes, and guides for operating private CrypterChat nodes.
    </p>

    <div class="blog-grid">
      {#each data.posts as post}
        <a href={`/blog/${post.slug}`} class="blog-card">
          <div class={`blog-thumb ${post.thumbColor}`}>
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </div>
          <div class="blog-info">
            <div class="blog-tag">{post.tag}</div>
            <div class="blog-title">{post.title}</div>
            <div class="blog-excerpt">{post.excerpt}</div>
            <div class="blog-meta">
              <span>{post.author}</span>
              <span>·</span>
              <span>{formatDate(post.date)}</span>
            </div>
          </div>
        </a>
      {/each}
    </div>
  </div>
</section>
