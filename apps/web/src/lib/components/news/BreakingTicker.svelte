<script lang="ts">
  import type { Article } from '@w1/sdk';

  export let items: Article[] = [];
  export let articles: Article[] = [];

  $: displayItems = articles.length > 0 ? articles : items;
</script>

{#if displayItems && displayItems.length > 0}
  <div class="breaking-ticker" role="region" aria-label="Breaking News">
    <div class="ticker-inner container">
      <div class="badge badge-breaking">BREAKING</div>
      <div class="ticker-items" role="marquee" aria-live="polite">
        {#each displayItems as item, idx}
          <a href="/news/{item.slug}" class="ticker-link">
            <span class="ticker-title">{item.title}</span>
            {#if idx < items.length - 1}
              <span class="ticker-separator" aria-hidden="true">•</span>
            {/if}
          </a>
        {/each}
      </div>
    </div>
  </div>
{/if}

<style>
  .breaking-ticker {
    background: var(--danger-subtle);
    border-bottom: 1px solid rgba(239, 68, 68, 0.2);
    padding: 0.5rem 0;
  }

  .ticker-inner {
    display: flex;
    align-items: center;
    gap: 1rem;
    overflow: hidden;
  }

  .ticker-items {
    display: flex;
    align-items: center;
    gap: 1rem;
    white-space: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    -ms-overflow-style: none;
  }

  .ticker-items::-webkit-scrollbar {
    display: none;
  }

  .ticker-link {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .ticker-link:hover .ticker-title {
    color: var(--danger);
    text-decoration: underline;
  }

  .ticker-separator {
    color: var(--text-muted);
  }
</style>
