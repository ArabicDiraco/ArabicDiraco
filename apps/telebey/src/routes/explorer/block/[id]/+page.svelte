<script lang="ts">
  import ExplorerShell from '$lib/components/explorer/ExplorerShell.svelte';
  import RecordList from '$lib/components/explorer/RecordList.svelte';
  import {
    EXPLORER_BASE,
    formatBytes,
    formatDecimal,
    formatNumber,
    formatRelativeTime,
    formatTimestamp
  } from '$lib/components/explorer/explorerFormat';
  import type { PageData } from './$types';

  export let data: PageData;

  let copiedKey = '';
  async function copyText(key: string, value: string) {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(value);
      copiedKey = key;
      setTimeout(() => {
        if (copiedKey === key) copiedKey = '';
      }, 1500);
    } catch {
      /* ignore */
    }
  }

  $: blk = data.block;
  $: hasPrev = blk.height > 0;
  $: hasNext = data.status.height !== null && blk.height < data.status.height;
</script>

<svelte:head>
  <title>Block #{blk.height} | TeleChain Explorer | Telebey</title>
  <meta
    name="description"
    content="X11 block #{blk.height} carrying {data.records.length} encrypted communication records on the TeleChain Block Explorer."
  />
</svelte:head>

<ExplorerShell
  status={data.status}
  title="Block #{formatNumber(blk.height)}"
  subtitle="Sealed {formatRelativeTime(blk.timestamp)} · {formatNumber(blk.txCount)} communication records · {formatBytes(blk.sizeBytes)}"
  breadcrumbs={[
    { label: 'Blocks', href: `${EXPLORER_BASE}/blocks` },
    { label: `#${blk.height}` }
  ]}
  compact
/>

<section class="ex-page-sec">
  <div class="tb-container">
    <div class="ex-nav-bar">
      <div class="ex-nav-btns">
        {#if hasPrev}
          <a href="{EXPLORER_BASE}/block/{blk.height - 1}" class="btn btn--soft btn--small">
            ← Block #{blk.height - 1}
          </a>
        {/if}
        {#if hasNext}
          <a href="{EXPLORER_BASE}/block/{blk.height + 1}" class="btn btn--soft btn--small">
            Block #{blk.height + 1} →
          </a>
        {/if}
      </div>

      <a href="{EXPLORER_BASE}/api/v1/blocks/{blk.height}" target="_blank" rel="noopener noreferrer" class="btn btn--ink btn--small">
        View JSON
      </a>
    </div>

    <div class="ex-panel ex-spec-panel">
      <div class="ex-panel-head">
        <h2>Block specification</h2>
      </div>
      <dl class="ex-spec-list">
        <div class="ex-spec-row">
          <dt>Height</dt>
          <dd class="ex-num">#{formatNumber(blk.height)}</dd>
        </div>

        <div class="ex-spec-row">
          <dt>Block hash</dt>
          <dd class="ex-copy-cell">
            <span class="ex-mono">{blk.hash}</span>
            <button type="button" class="ex-copy-btn" on:click={() => copyText('hash', blk.hash)}>
              {copiedKey === 'hash' ? 'Copied' : 'Copy'}
            </button>
          </dd>
        </div>

        <div class="ex-spec-row">
          <dt>Previous hash</dt>
          <dd class="ex-mono">
            {#if blk.height > 0}
              <a href="{EXPLORER_BASE}/block/{blk.height - 1}" class="ex-link">{blk.previousHash}</a>
            {:else}
              {blk.previousHash}
            {/if}
          </dd>
        </div>

        <div class="ex-spec-row">
          <dt>Merkle root</dt>
          <dd class="ex-copy-cell">
            <span class="ex-mono">{blk.merkleRoot}</span>
            <button type="button" class="ex-copy-btn" on:click={() => copyText('merkle', blk.merkleRoot)}>
              {copiedKey === 'merkle' ? 'Copied' : 'Copy'}
            </button>
          </dd>
        </div>

        <div class="ex-spec-row">
          <dt>Timestamp</dt>
          <dd>{formatTimestamp(blk.timestamp)} ({formatRelativeTime(blk.timestamp)})</dd>
        </div>

        <div class="ex-spec-row">
          <dt>Algorithm</dt>
          <dd class="ex-mono">{blk.algorithm === 'x11' ? 'X11 (TeleChain proof of work)' : blk.algorithm}</dd>
        </div>

        <div class="ex-spec-row">
          <dt>Records & payload size</dt>
          <dd class="ex-num">{formatNumber(blk.txCount)} records · {formatBytes(blk.sizeBytes)}</dd>
        </div>

        {#if blk.totalFees !== null}
          <div class="ex-spec-row">
            <dt>Total fees</dt>
            <dd class="ex-num">{formatDecimal(blk.totalFees, 8)}</dd>
          </div>
        {/if}

        <div class="ex-spec-row">
          <dt>Difficulty & nonce</dt>
          <dd class="ex-num">
            {blk.source === 'cdci'
              ? `${formatDecimal(blk.difficulty, 6)} · nonce ${formatNumber(blk.nonce)}`
              : `${blk.difficulty ?? 0} leading zero nibbles · nonce ${formatNumber(blk.nonce)}`}
          </dd>
        </div>

        {#if blk.sealedBy}
          <div class="ex-spec-row">
            <dt>Sealed by</dt>
            <dd class="ex-mono">{blk.sealedBy}</dd>
          </div>
        {/if}
      </dl>
    </div>

    <div class="ex-panel">
      <div class="ex-panel-head">
        <div>
          <h2>Records in Block #{blk.height}</h2>
          <p class="ex-panel-sub">
            {formatNumber(data.records.length)} encrypted communication digests confirmed in this block
          </p>
        </div>
      </div>

      <RecordList records={data.records} emptyText="Genesis or empty block — no communication records sealed here." />
    </div>
  </div>
</section>

<style>
  .ex-page-sec {
    padding-block: clamp(1.5rem, 3.2vw, 2.5rem) clamp(3rem, 6vw, 4.75rem);
    background: #ffffff;
  }

  .ex-nav-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 1.25rem;
  }

  .ex-nav-btns {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
  }

  .ex-panel {
    border: 0;
    border-radius: var(--r-m);
    background: #ffffff;
    overflow: hidden;
  }

  .ex-spec-panel {
    margin-bottom: 1.5rem;
  }

  .ex-panel-head {
    padding: 1.15rem 1.25rem 0.75rem;
    border-bottom: 0;
  }

  .ex-panel-head h2 {
    font-size: 1.25rem;
  }

  .ex-panel-sub {
    margin-top: 0.2rem;
    font-size: 0.9rem;
    color: var(--muted);
  }

  .ex-spec-list {
    margin: 0;
    display: grid;
  }

  .ex-spec-row {
    display: grid;
    grid-template-columns: 14rem minmax(0, 1fr);
    gap: 0.5rem 1.25rem;
    align-items: baseline;
    padding: 0.85rem 1.25rem;
    border-top: 0;
  }

  .ex-spec-row:first-child {
    border-top: 0;
  }

  .ex-spec-row dt {
    font-size: 0.9rem;
    font-weight: 700;
    color: var(--muted);
  }

  .ex-spec-row dd {
    margin: 0;
    font-size: 0.95rem;
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .ex-mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.86rem !important;
  }

  .ex-num {
    font-variant-numeric: tabular-nums;
  }

  .ex-copy-cell {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
  }

  .ex-copy-btn {
    padding: 0.2rem 0.6rem;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: #f6f9fd;
    color: var(--ink);
    font-size: 0.78rem;
    font-weight: 700;
  }

  .ex-copy-btn:hover {
    background: var(--pale);
  }

  .ex-link {
    color: var(--deep);
    font-weight: 600;
  }

  .ex-link:hover {
    text-decoration: underline;
  }

  @media (max-width: 720px) {
    .ex-spec-row {
      grid-template-columns: 1fr;
      padding: 0.85rem 1rem;
    }
    .ex-panel-head {
      padding-inline: 1rem;
    }
  }
</style>
