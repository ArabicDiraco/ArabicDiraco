<script lang="ts">
  export let kicker = '';
  export let title: string;
  export let href = '';
  export let headingId = '';
</script>

<header class="content-head">
  {#if kicker}
    <p class="content-kicker">{kicker}</p>
  {/if}
  <div class="content-head-row">
    <h2 class="content-title" id={headingId || undefined}>{title}</h2>
    {#if href}
      <a class="content-view-all" {href}>View all <span aria-hidden="true">→</span></a>
    {/if}
  </div>
</header>

<style>
  .content-head {
    margin-bottom: 1.35rem;
  }

  .content-kicker {
    margin: 0 0 0.4rem;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-muted);
  }

  .content-head-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
  }

  .content-title {
    margin: 0;
    flex: 1;
    font-family: var(--font-serif);
    font-size: clamp(1.7rem, 3.2vw, 2.4rem);
    font-weight: 500;
    letter-spacing: -0.03em;
    line-height: 1.12;
    color: var(--ink);
  }

  .content-view-all {
    flex-shrink: 0;
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--text-muted);
    white-space: nowrap;
  }

  .content-view-all:hover {
    color: var(--navy);
  }
</style>
