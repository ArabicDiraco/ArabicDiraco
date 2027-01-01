<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;
</script>

<svelte:head>
  <title>{data.item.title} | CrypterChat</title>
</svelte:head>

<section class="container" style="padding-block: 4.5rem; max-width: 820px; min-height: 62vh;">
  <div style="display: inline-flex; align-items: center; gap: 10px; margin-bottom: 1.5rem;">
    <span class="card-badge-icon" style={`background: ${data.item.accentBg}; color: ${data.item.accentColor};`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    </span>
    <span style="font-weight: 700; font-size: 16px;">{data.item.name}</span>
  </div>

  <h1 style="font-size: clamp(2rem, 4vw, 2.8rem); font-weight: 800; line-height: 1.15; letter-spacing: -0.02em; margin-bottom: 1.75rem;">
    {data.item.title}
  </h1>

  <div class="cc-prose">
    {#if data.item.isQuote}
      <blockquote style="font-size: 1.25rem; font-style: italic;">{data.item.body}</blockquote>
    {:else}
      <p style="font-size: 1.15rem; line-height: 1.8;">{data.item.body}</p>
    {/if}
  </div>

  <div style="margin-top: 3rem; padding-top: 1.5rem; border-top: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;">
    <a href="/" style="color: #1a73e8; font-weight: 600;">← Back to CrypterChat</a>
    <a href="/server" class="btn btn-primary">Deploy Your Server</a>
  </div>
</section>
