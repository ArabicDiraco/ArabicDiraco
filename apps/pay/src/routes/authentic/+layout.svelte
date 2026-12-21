<script lang="ts">
  import { page } from '$app/stores';
  import { AUTHENTIC_NAV } from '$lib/authentic';

  $: path = $page.url.pathname;
</script>

<div class="frame">
  <nav class="subnav" aria-label="AUTHENTIC sections">
    <a href="/authentic" class="subbrand" aria-label="AUTHENTIC home">
      <img src="/authentic/app-icon.png" alt="" width="24" height="24" />
      <img src="/authentic/wordmark.svg" alt="AUTHENTIC" width="108" height="13" class="wordmark" />
    </a>
    <div class="pills">
      {#each AUTHENTIC_NAV as item}
        {@const active = path === item.href}
        <a href={item.href} class="pill" class:active aria-current={active ? 'page' : undefined}>{item.label}</a>
      {/each}
    </div>
  </nav>
  <slot />
</div>

<style>
  .subnav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.875rem var(--gutter);
    background: #ffffff;
    border-bottom: 1px solid var(--ad-line);
  }

  .subbrand {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    flex: none;
    text-decoration: none;
  }

  .subbrand img:first-child {
    border-radius: var(--radius-sm);
  }

  .wordmark {
    height: 0.8125rem;
    width: auto;
  }

  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    min-height: 2rem;
    padding: 0.25rem 0.875rem;
    border-radius: 999px;
    background: var(--ad-fill);
    color: var(--ad-ink);
    font-family: var(--ad-heading-font);
    font-size: 0.8125rem;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }

  .pill:hover {
    background: var(--ad-fill-hover);
  }

  .pill.active {
    background: var(--ad-ink);
    color: #ffffff;
  }

  @media (max-width: 860px) {
    .subnav {
      flex-direction: column;
      align-items: flex-start;
    }

    .pills {
      width: 100%;
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
      padding-bottom: 0.125rem;
    }

    .pills::-webkit-scrollbar {
      display: none;
    }
  }
</style>
