<script lang="ts">
  import ExplorerShell from '$lib/components/explorer/ExplorerShell.svelte';
  import BlockList from '$lib/components/explorer/BlockList.svelte';
  import { EXPLORER_BASE, formatNumber } from '$lib/components/explorer/explorerFormat';
  import type { PageData } from './$types';

  export let data: PageData;

  $: hasPrevious = data.offset > 0;
  $: hasNext = data.offset + data.limit < data.total;
</script>

<svelte:head>
  <title>X11 Blocks | TeleChain Explorer | Telebey</title>
  <meta name="description" content="Browse sealed X11 blocks indexed by the TeleChain Block Explorer." />
</svelte:head>

<ExplorerShell
  status={data.status}
  title="X11 Blocks"
  subtitle="Every sealed block links encrypted communication commitments into an append-only X11 chain."
  breadcrumbs={[{ label: 'Blocks' }]}
  compact
/>

<section class="ex-page-sec">
  <div class="tb-container">
    <div class="ex-panel">
      <div class="ex-panel-head">
        <div>
          <h2>Sealed blocks</h2>
          <p class="ex-panel-sub">
            {formatNumber(data.total)} blocks sealed on {data.status.network}
          </p>
        </div>
        <a href="{EXPLORER_BASE}/api/v1/blocks" target="_blank" rel="noopener noreferrer" class="ex-panel-action">
          View JSON →
        </a>
      </div>

      <BlockList blocks={data.blocks} />
    </div>

    <div class="ex-pager">
      <div class="ex-pager-btns">
        {#if hasPrevious}
          <a href="{EXPLORER_BASE}/blocks?offset={Math.max(0, data.offset - data.limit)}" class="btn btn--soft btn--small">
            ← Newer blocks
          </a>
        {/if}
        {#if hasNext}
          <a href="{EXPLORER_BASE}/blocks?offset={data.offset + data.limit}" class="btn btn--soft btn--small">
            Older blocks →
          </a>
        {/if}
      </div>
      <span class="ex-pager-info">
        Showing {data.blocks.length} of {formatNumber(data.total)} blocks
      </span>
    </div>
  </div>
</section>

<style>
  .ex-page-sec {
    padding-block: clamp(1.75rem, 3.5vw, 2.75rem) clamp(3rem, 6vw, 4.75rem);
    background: #ffffff;
  }

  .ex-panel {
    border: 0;
    border-radius: var(--r-m);
    background: #ffffff;
    overflow: hidden;
  }

  .ex-panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.2rem 1.25rem 0.75rem;
    border-bottom: 0;
  }

  .ex-panel-head h2 {
    font-size: 1.3rem;
  }

  .ex-panel-sub {
    margin-top: 0.2rem;
    font-size: 0.9rem;
    color: var(--muted);
  }

  .ex-panel-action {
    flex: none;
    color: var(--deep);
    font-weight: 700;
    font-size: 0.92rem;
  }

  .ex-panel-action:hover {
    text-decoration: underline;
  }

  .ex-pager {
    margin-top: 1.25rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .ex-pager-btns {
    display: flex;
    gap: 0.6rem;
  }

  .ex-pager-info {
    font-size: 0.9rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
</style>
