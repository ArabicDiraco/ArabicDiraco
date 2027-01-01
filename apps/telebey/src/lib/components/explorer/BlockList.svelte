<script lang="ts">
  import type { ExplorerBlock } from '$lib/server/chatscan';
  import { EXPLORER_BASE, formatBytes, formatNumber, formatRelativeTime, shortHash } from './explorerFormat';

  export let blocks: ExplorerBlock[] = [];
  export let emptyText = 'No blocks sealed yet.';
</script>

{#if blocks.length === 0}
  <div class="ex-empty">
    <p>{emptyText}</p>
  </div>
{:else}
  <ul class="ex-blocks">
    {#each blocks as blk (blk.hash)}
      <li>
        <a href="{EXPLORER_BASE}/block/{blk.height}" class="ex-blk-row">
          <div class="ex-blk-badge" aria-hidden="true">
            <span>#{blk.height}</span>
          </div>
          <div class="ex-blk-body">
            <div class="ex-blk-top">
              <strong>Block #{formatNumber(blk.height)}</strong>
              <span class="ex-blk-time">{formatRelativeTime(blk.timestamp)}</span>
            </div>
            <div class="ex-blk-hash">{shortHash(blk.hash, 16, 10)}</div>
            <div class="ex-blk-meta">
              <span>{formatNumber(blk.txCount)} records</span>
              <span class="ex-dot" aria-hidden="true">·</span>
              <span>{formatBytes(blk.sizeBytes)}</span>
              {#if blk.difficulty !== null}
                <span class="ex-dot" aria-hidden="true">·</span>
                <span>diff {blk.difficulty}</span>
              {/if}
            </div>
          </div>
        </a>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .ex-empty {
    padding: 2.25rem 1.25rem;
    text-align: center;
    color: var(--muted);
    font-size: 0.96rem;
  }

  .ex-blocks {
    display: grid;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .ex-blocks > li {
    border-top: 0;
  }

  .ex-blocks > li:first-child {
    border-top: 0;
  }

  .ex-blk-row {
    display: flex;
    align-items: center;
    gap: 0.95rem;
    padding: 0.95rem 1.25rem;
    transition: background-color 120ms ease;
  }

  .ex-blk-row:hover {
    background: #f8fbff;
  }

  .ex-blk-badge {
    flex: none;
    min-width: 52px;
    height: 44px;
    padding: 0 0.55rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
    background: var(--pale);
    color: var(--deep);
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 0.98rem;
    font-variant-numeric: tabular-nums;
    clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 0 100%);
  }

  .ex-blk-body {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 0.2rem;
  }

  .ex-blk-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .ex-blk-top strong {
    color: var(--ink);
    font-size: 0.98rem;
    font-variant-numeric: tabular-nums;
  }

  .ex-blk-time {
    font-size: 0.84rem;
    color: var(--muted);
    white-space: nowrap;
  }

  .ex-blk-hash {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.84rem;
    color: var(--deep);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ex-blk-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.84rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .ex-dot {
    color: #a9b6c8;
  }

  @media (max-width: 640px) {
    .ex-blk-row {
      padding: 0.9rem 1rem;
    }
  }
</style>
