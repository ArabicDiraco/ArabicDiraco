<script lang="ts">
  import { onMount } from 'svelte';
  import RecordList from '$lib/components/explorer/RecordList.svelte';
  import BlockList from '$lib/components/explorer/BlockList.svelte';
  import {
    EXPLORER_BASE,
    formatBytes,
    formatDecimal,
    formatNumber,
    formatRelativeTime,
    formatUsd,
    shortHash
  } from '$lib/components/explorer/explorerFormat';
  import type { ExplorerBlock, ExplorerRecord, ExplorerStatus } from '$lib/server/chatscan';
  import type { PageData } from './$types';

  export let data: PageData;

  let status: ExplorerStatus = data.status;
  let records: ExplorerRecord[] = data.records;
  let blocks: ExplorerBlock[] = data.blocks;
  let recordsTotal = data.recordsTotal;
  let blocksTotal = data.blocksTotal;

  let openCard: Record<'network' | 'day' | 'value', boolean> = {
    network: false,
    day: false,
    value: false
  };
  let selectedProtocol = 'ALL';
  let selectedStatus = 'ALL';
  let liveConnected = false;

  $: status = data.status;
  $: records = data.records;
  $: blocks = data.blocks;
  $: recordsTotal = data.recordsTotal;
  $: blocksTotal = data.blocksTotal;

  $: protocols = ['ALL', ...Array.from(new Set(records.map((r) => r.protocol)))];

  $: filteredRecords = records.filter((rec) => {
    if (selectedProtocol !== 'ALL' && rec.protocol !== selectedProtocol) return false;
    if (selectedStatus !== 'ALL' && rec.status !== selectedStatus) return false;
    return true;
  });

  function toggleCard(key: 'network' | 'day' | 'value') {
    openCard = { ...openCard, [key]: !openCard[key] };
  }

  $: serverStateLabel =
    status.status === 'online'
      ? 'Server Active'
      : status.status === 'paused'
        ? 'Sealer Paused'
        : status.status === 'syncing'
          ? 'Server Syncing'
          : status.status === 'degraded'
            ? 'Server Degraded'
            : 'Node Offline';

  $: networkStatusLabel =
    status.status === 'online'
      ? 'Online'
      : status.status === 'degraded'
        ? 'Degraded'
        : status.status === 'syncing'
          ? 'Syncing'
          : status.status === 'paused'
            ? 'Paused'
            : 'Offline';

  onMount(() => {
    if (typeof EventSource === 'undefined') return;
    const stream = new EventSource(`${EXPLORER_BASE}/api/v1/stream`);

    stream.addEventListener('open', () => {
      liveConnected = true;
    });

    stream.addEventListener('status', (ev) => {
      liveConnected = true;
      try {
        const incoming = JSON.parse((ev as MessageEvent).data) as ExplorerStatus;
        status = {
          ...incoming,
          network:
            incoming.network === 'x11-local'
              ? 'telechain-x11'
              : incoming.network.replace(/chatscan/gi, 'telechain'),
          chainId:
            incoming.chainId === 'x11:local'
              ? 'telechain:x11'
              : incoming.chainId.replace(/chatscan/gi, 'telechain'),
          algorithm: incoming.algorithm.replace(/chatscan/gi, 'telechain')
        };
      } catch {
        /* ignore malformed event */
      }
    });

    stream.addEventListener('record', (ev) => {
      try {
        const rec = JSON.parse((ev as MessageEvent).data) as ExplorerRecord;
        const without = records.filter((item) => item.ref !== rec.ref);
        records = [rec, ...without].slice(0, 24);
        recordsTotal = Math.max(recordsTotal, records.length);
      } catch {
        /* ignore */
      }
    });

    stream.addEventListener('block', (ev) => {
      try {
        const blk = JSON.parse((ev as MessageEvent).data) as ExplorerBlock;
        const without = blocks.filter((item) => item.hash !== blk.hash);
        blocks = [blk, ...without].slice(0, 6);
        blocksTotal = Math.max(blocksTotal, blk.height + 1);
      } catch {
        /* ignore */
      }
    });

    stream.addEventListener('error', () => {
      liveConnected = false;
    });

    return () => {
      stream.close();
    };
  });
</script>

<svelte:head>
  <title>TeleChain Block Explorer | Telebey</title>
  <meta
    name="description"
    content="Explore encrypted communication digests and sealed X11 blocks in real time on the TeleChain Block Explorer by Telebey."
  />
</svelte:head>

<!-- CrypterScan-inspired asymmetrical hero + 3 BLACK metric cards inside Telebey shell -->
<section class="tc-top">
  <div class="tb-container">
    <div class="tc-hero-grid">
      <div class="tc-hero-left">
        <nav class="tc-live-crumbs" aria-label="Live network metrics">
          <a href={EXPLORER_BASE} class="tc-home-ico" aria-label="TeleChain home">
            <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path d="M10 2.5 2.5 9h2v8h4.2v-5h2.6v5h4.2V9h2L10 2.5Z" />
            </svg>
          </a>
          <span class="tc-crumb-dot" aria-hidden="true">•</span>
          <span>AT Fee: <strong>{formatUsd(status.fee.estimateUsd)}</strong></span>
          <span class="tc-crumb-dot" aria-hidden="true">•</span>
          <span>
            Unconfirmed TXS: <strong>{formatNumber(status.unconfirmed.count)} ({formatBytes(status.unconfirmed.bytes)})</strong>
          </span>
          <span class="tc-crumb-dot" aria-hidden="true">•</span>
          <span>
            tx Counts: <strong>{formatNumber(status.throughput.records)} ({status.throughput.tps} TPS)</strong>
          </span>
        </nav>

        <h1>For the people who value private communication</h1>

        <div class="tc-subnav">
          <a href={EXPLORER_BASE} class="tc-tab tc-tab--active">Overview</a>
          <a href="{EXPLORER_BASE}/blocks" class="tc-tab">Blocks</a>
          <a href="{EXPLORER_BASE}/search" class="tc-tab">Search</a>
          <a href="{EXPLORER_BASE}/privacy" class="tc-tab">Privacy & X11</a>
          <a href="{EXPLORER_BASE}/api/v1/status" target="_blank" rel="noopener noreferrer" class="tc-tab tc-tab--api">
            JSON API ↗
          </a>
        </div>
      </div>

      <div class="tc-hero-right">
        <div class="tc-toggle-row">
          <div
            class="tc-toggle"
            class:tc-toggle--off={status.status === 'paused' || status.status === 'offline'}
            class:tc-toggle--warn={status.status === 'degraded' || status.status === 'syncing'}
            role="img"
            aria-label={serverStateLabel}
          >
            <div class="tc-toggle-thumb"></div>
          </div>
          <span class="tc-toggle-label">{serverStateLabel}</span>
        </div>

        <form class="tc-search" action="{EXPLORER_BASE}/search" method="get" role="search">
          <label class="sr-only" for="tc-search-input">Search TeleChain Explorer</label>
          <input
            id="tc-search-input"
            name="q"
            type="search"
            autocomplete="off"
            spellcheck="false"
            placeholder={'Search by {HASH}/{ID-number}, record hash, block hash or height'}
          />
          <button type="submit">Search</button>
        </form>

        <div class="tc-hero-actions">
          <a href="{EXPLORER_BASE}/blocks" class="tc-pill-btn tc-pill-btn--light">Browse X11 blocks</a>
          <a href="{EXPLORER_BASE}/privacy" class="tc-pill-btn tc-pill-btn--dark">Zero-content proof</a>
        </div>
      </div>
    </div>

    <!-- 3 BLACK CARDS (CrypterScan 3-column grid with expandable detail dropdowns) -->
    <div class="tc-black-grid">
      <!-- Card 1: Network Status -->
      <div class="tc-black-card">
        <div class="tc-card-head">
          <div class="tc-card-kicker">Network Status</div>
          <span class="tc-live-dot" data-online={status.status === 'online'} aria-hidden="true"></span>
        </div>
        <div class="tc-card-value">{networkStatusLabel}</div>
        <div class="tc-card-caption">Height {formatNumber(status.height ?? 0)} on {status.network}</div>

        <button
          type="button"
          class="tc-card-toggle"
          aria-expanded={openCard.network}
          on:click={() => toggleCard('network')}
        >
          <span>Network Status detail</span>
          <svg class:tc-rot={openCard.network} viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="m4 6 4 4 4-4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        {#if openCard.network}
          <dl class="tc-card-rows">
            {#if status.chain.backend === 'cdci'}
              <div><dt>Chain</dt><dd class="tc-mono">{status.chainId} ({status.chain.chain})</dd></div>
              <div><dt>Algorithm</dt><dd class="tc-mono">X11 (11 rounds)</dd></div>
              <div><dt>Tip hash</dt><dd class="tc-mono">{status.tipHash ? shortHash(status.tipHash, 10, 8) : '—'}</dd></div>
              <div><dt>Difficulty</dt><dd>{status.chain.difficulty === null ? '—' : formatDecimal(status.chain.difficulty, 6)}</dd></div>
              <div><dt>Peers</dt><dd>{status.chain.peers === null ? '—' : formatNumber(status.chain.peers)}</dd></div>
              <div><dt>Mempool</dt><dd>{formatNumber(status.chain.mempool.size)} tx ({formatBytes(status.chain.mempool.bytes)})</dd></div>
              <div><dt>Node</dt><dd class="tc-mono">{status.chain.subversion ?? 'TeleChain Core'}</dd></div>
            {:else}
              <div><dt>Chain ID</dt><dd class="tc-mono">{status.chainId}</dd></div>
              <div><dt>Algorithm</dt><dd class="tc-mono">{status.algorithm}</dd></div>
              <div><dt>Tip hash</dt><dd class="tc-mono">{status.tipHash ? shortHash(status.tipHash, 10, 8) : '—'}</dd></div>
              <div><dt>Last block</dt><dd>{formatRelativeTime(Date.now() - (status.tipAgeMs ?? 0))}</dd></div>
              <div><dt>Seal interval</dt><dd>{Math.round((status.sealer?.intervalMs ?? 15000) / 1000)}s</dd></div>
              <div><dt>Difficulty</dt><dd>{status.sealer.difficultyNibbles} leading zero nibbles</dd></div>
            {/if}
          </dl>
        {/if}
      </div>

      <!-- Card 2: 24H Status -->
      <div class="tc-black-card">
        <div class="tc-card-head">
          <div class="tc-card-kicker">24H Status</div>
        </div>
        <div class="tc-card-value">{formatNumber(status.last24h.records)} records</div>
        <div class="tc-card-caption">{formatBytes(status.last24h.bytes)} of ciphertext indexed</div>

        <button
          type="button"
          class="tc-card-toggle"
          aria-expanded={openCard.day}
          on:click={() => toggleCard('day')}
        >
          <span>24H Status detail</span>
          <svg class:tc-rot={openCard.day} viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="m4 6 4 4 4-4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        {#if openCard.day}
          <dl class="tc-card-rows">
            <div><dt>Records</dt><dd>{formatNumber(status.last24h.records)}</dd></div>
            {#if status.chain.backend === 'cdci'}
              <div><dt>Anchored on chain</dt><dd>{formatNumber(status.perRecord.anchored)}</dd></div>
            {:else}
              <div><dt>Blocks sealed</dt><dd>{formatNumber(status.last24h.blocks ?? 0)}</dd></div>
            {/if}
            <div><dt>Ciphertext</dt><dd>{formatBytes(status.last24h.bytes)}</dd></div>
            <div><dt>Fees</dt><dd>{formatDecimal(status.last24h.fees, 4)}</dd></div>
            <div><dt>Confirmed</dt><dd>{formatNumber(status.perRecord.confirmed)}</dd></div>
            {#if status.chain.backend === 'cdci'}
              <div><dt>ChainLocked</dt><dd>{formatNumber(status.perRecord.chainlocked)}</dd></div>
            {:else}
              <div><dt>Rejected</dt><dd>{formatNumber(status.perRecord.rejected)}</dd></div>
            {/if}
          </dl>
        {/if}
      </div>

      <!-- Card 3: Value / TX -->
      <div class="tc-black-card">
        <div class="tc-card-head">
          <div class="tc-card-kicker">Value / TX</div>
        </div>
        <div class="tc-card-value">{formatBytes(status.perRecord.averageSizeBytes)}</div>
        <div class="tc-card-caption">Average ciphertext size per record</div>

        <button
          type="button"
          class="tc-card-toggle"
          aria-expanded={openCard.value}
          on:click={() => toggleCard('value')}
        >
          <span>Value / TX detail</span>
          <svg class:tc-rot={openCard.value} viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="m4 6 4 4 4-4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        {#if openCard.value}
          <dl class="tc-card-rows">
            <div><dt>AT fee estimate</dt><dd>{formatUsd(status.fee.estimateUsd)}</dd></div>
            <div><dt>Base fee</dt><dd>{formatUsd(status.fee.baseUsd)}</dd></div>
            <div><dt>Mempool pressure</dt><dd>{formatDecimal(status.fee.pressure, 2)}</dd></div>
            <div><dt>Average fee</dt><dd>{formatDecimal(status.perRecord.averageFee, 4)}</dd></div>
            <div><dt>Unconfirmed</dt><dd>{formatNumber(status.unconfirmed.count)}</dd></div>
            <div><dt>Throughput</dt><dd>{status.throughput.tps} TPS</dd></div>
          </dl>
        {/if}
      </div>
    </div>
  </div>
</section>

<!-- Muted CrypterScan-style ledger section -->
<section class="tc-ledger-sec">
  <div class="tb-container">
    <div class="tc-notice-card">
      <div class="tc-notice-ico" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      </div>
      <div>
        <strong>Communication content is never indexed</strong>
        <p>
          Every entry below is a communication record referenced as <code>{'{HASH}/{ID-number}'}</code>. TeleChain encrypts communications end-to-end on user devices, so the explorer only ever receives a ciphertext digest, its byte size, and routing metadata.
        </p>
      </div>
    </div>

    <div class="tc-table-card">
      <div class="tc-table-head">
        <div>
          <div class="tc-kicker-sm">HASH ID · LATEST TX RECORDS</div>
          <p class="tc-table-sub">
            Showing {filteredRecords.length} of {formatNumber(recordsTotal)} indexed communication digests — click any TX to inspect
          </p>
        </div>
        <a href="{EXPLORER_BASE}/search" class="tc-head-link">Search all TX →</a>
      </div>

      <div class="tc-filter-bar" role="toolbar" aria-label="Filter records">
        <div class="tc-filter-group">
          {#each protocols as proto}
            <button
              type="button"
              class="tc-chip"
              aria-pressed={selectedProtocol === proto}
              on:click={() => (selectedProtocol = proto)}
            >
              {proto === 'ALL' ? 'All protocols' : proto}
            </button>
          {/each}
        </div>
        <div class="tc-filter-group">
          {#each ['ALL', 'confirmed', 'pending', 'rejected'] as st}
            <button
              type="button"
              class="tc-chip tc-chip--soft"
              aria-pressed={selectedStatus === st}
              on:click={() => (selectedStatus = st)}
            >
              {st === 'ALL' ? 'Any status' : st}
            </button>
          {/each}
        </div>
      </div>

      <RecordList
        records={filteredRecords}
        emptyText="No communication records match the selected filters."
      />
    </div>

    <div class="tc-table-card tc-blocks-gap">
      <div class="tc-table-head">
        <div>
          <div class="tc-kicker-sm">X11 BLOCKS</div>
          <p class="tc-table-sub">{formatNumber(blocksTotal)} blocks sealed on {status.network}</p>
        </div>
        <a href="{EXPLORER_BASE}/blocks" class="tc-head-link">Browse all blocks →</a>
      </div>

      <BlockList {blocks} />
    </div>

    <div class="tc-bottom-actions">
      <a href="{EXPLORER_BASE}/blocks" class="tc-pill-btn tc-pill-btn--outline">Browse all blocks</a>
      <a href="{EXPLORER_BASE}/privacy" class="tc-pill-btn tc-pill-btn--outline">What TeleChain stores</a>
    </div>
  </div>
</section>

<style>
  /* ── Top Section (CrypterScan Hero + Black Cards) ── */
  .tc-top {
    background: #ffffff;
    padding-block: clamp(2rem, 4.5vw, 3.5rem) clamp(2.5rem, 5vw, 4rem);
  }

  .tc-hero-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: 2rem 3rem;
    align-items: start;
    margin-bottom: clamp(2rem, 4.2vw, 3.25rem);
  }

  .tc-kicker {
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .tc-live-crumbs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem 0.65rem;
    margin-top: 0.9rem;
    font-size: 0.88rem;
    color: #3d4b64;
    font-variant-numeric: tabular-nums;
  }

  .tc-live-crumbs strong {
    color: var(--ink);
    font-weight: 700;
  }

  .tc-home-ico {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 7px;
    background: #f1f5fb;
    color: var(--ink);
  }

  .tc-crumb-dot {
    color: #c1ccdc;
  }

  .tc-hero-left h1 {
    margin-top: 1.25rem;
    font-size: clamp(2.15rem, 4.2vw, 3.2rem);
    line-height: 1.08;
    letter-spacing: -0.025em;
    color: var(--ink);
    max-width: 15ch;
  }

  .tc-subnav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    margin-top: 1.5rem;
  }

  .tc-tab {
    padding: 0.45rem 0.9rem;
    border-radius: 999px;
    background: #f3f6fb;
    color: #41506b;
    font-size: 0.88rem;
    font-weight: 700;
    transition: background-color 130ms ease, color 130ms ease;
  }

  .tc-tab:hover {
    background: #e4eefb;
    color: var(--ink);
  }

  .tc-tab--active {
    background: #111318;
    color: #ffffff;
  }

  .tc-tab--active:hover {
    background: #111318;
    color: #ffffff;
  }

  .tc-tab--api {
    background: var(--pale);
    color: var(--deep);
  }

  /* ── Right Column (Toggle + Search + Pills) ── */
  .tc-hero-right {
    display: grid;
    gap: 1.15rem;
  }

  .tc-toggle-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.7rem;
  }

  .tc-toggle {
    position: relative;
    display: flex;
    width: 44px;
    height: 24px;
    padding: 2px;
    justify-content: flex-end;
    align-items: center;
    border-radius: 999px;
    background: #22c57e;
    box-shadow: inset 1px 1px 2px rgba(16, 32, 58, 0.22);
  }

  .tc-toggle--off {
    justify-content: flex-start;
    background: #cbd5e1;
  }

  .tc-toggle--warn {
    background: #f59e0b;
  }

  .tc-toggle-thumb {
    width: 20px;
    height: 20px;
    border-radius: 999px;
    background: #ffffff;
    box-shadow: 0 2px 6px rgba(16, 32, 58, 0.22);
  }

  .tc-toggle-label {
    font-weight: 700;
    font-size: 0.96rem;
    color: var(--ink);
  }

  .tc-net-chip {
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    background: #f1f5fb;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.78rem;
    color: var(--muted);
  }

  .tc-aside-copy {
    font-size: 0.96rem;
    line-height: 1.65;
    color: var(--muted);
  }

  .tc-search {
    display: flex;
    gap: 0.55rem;
    align-items: center;
  }

  .tc-search input {
    flex: 1;
    min-width: 0;
    min-height: 3rem;
    padding: 0.6rem 1.05rem;
    border: 1.5px solid #d8e1ee;
    border-radius: 999px;
    background: #ffffff;
    color: var(--ink);
    font-size: 0.94rem;
    transition: border-color 140ms ease, box-shadow 140ms ease;
  }

  .tc-search input:focus {
    outline: none;
    border-color: #111318;
    box-shadow: 0 0 0 4px rgba(17, 19, 24, 0.08);
  }

  .tc-search button {
    flex: none;
    min-height: 3rem;
    padding: 0 1.4rem;
    border: 0;
    border-radius: 999px;
    background: #111318;
    color: #ffffff;
    font-weight: 700;
    font-size: 0.94rem;
    transition: background-color 140ms ease;
  }

  .tc-search button:hover {
    background: #252b38;
  }

  .tc-hero-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
  }

  .tc-pill-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 2.8rem;
    padding: 0.55rem 1.35rem;
    border-radius: 999px;
    font-size: 0.9rem;
    font-weight: 700;
    transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
  }

  .tc-pill-btn--light {
    background: #eff4fb;
    color: var(--ink);
  }

  .tc-pill-btn--light:hover {
    background: #111318;
    color: #ffffff;
  }

  .tc-pill-btn--dark {
    background: #111318;
    color: #ffffff;
  }

  .tc-pill-btn--dark:hover {
    background: var(--deep);
  }

  .tc-pill-btn--outline {
    background: #ffffff;
    border: 1.5px solid #dde4ef;
    color: var(--ink);
  }

  .tc-pill-btn--outline:hover {
    background: #111318;
    border-color: #111318;
    color: #ffffff;
  }

  /* ── 3 WHITE METRIC CARDS (clean flat white, zero shadows) ── */
  .tc-black-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.5rem;
    align-items: start;
  }

  .tc-black-card {
    padding: 1.75rem;
    border-radius: 14px;
    background: #f8fafd;
    border: 0;
    box-shadow: none;
    color: var(--ink);
    display: grid;
    gap: 0.45rem;
  }

  .tc-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .tc-card-kicker {
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .tc-live-dot {
    width: 9px;
    height: 9px;
    border-radius: 999px;
    background: #f59e0b;
  }

  .tc-live-dot[data-online='true'] {
    background: #22c57e;
  }

  .tc-card-value {
    margin-top: 0.2rem;
    font-family: var(--font-display);
    font-size: clamp(1.75rem, 2.7vw, 2.2rem);
    font-weight: 800;
    line-height: 1.1;
    color: var(--ink);
    font-variant-numeric: tabular-nums;
  }

  .tc-card-caption {
    font-size: 0.9rem;
    color: var(--muted);
    margin-bottom: 0.85rem;
  }

  .tc-card-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 0.72rem 0.95rem;
    border: 0;
    border-radius: 10px;
    background: #ffffff;
    color: var(--ink);
    font-size: 0.88rem;
    font-weight: 600;
    transition: background-color 140ms ease;
  }

  .tc-card-toggle:hover,
  .tc-card-toggle[aria-expanded='true'] {
    background: #eef4fc;
  }

  .tc-card-toggle svg {
    color: var(--muted);
    transition: transform 160ms ease;
  }

  .tc-rot {
    transform: rotate(180deg);
  }

  .tc-card-rows {
    margin: 0.65rem 0 0;
    padding: 0.5rem 0.85rem;
    border-radius: 10px;
    background: #ffffff;
    border: 0;
    display: grid;
  }

  .tc-card-rows > div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.45rem 0;
    border-top: 0;
    font-size: 0.84rem;
  }

  .tc-card-rows > div:first-child {
    border-top: 0;
  }

  .tc-card-rows dt {
    color: var(--muted);
    font-weight: 500;
  }

  .tc-card-rows dd {
    margin: 0;
    color: var(--ink);
    font-weight: 600;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .tc-mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.8rem !important;
  }

  /* ── Muted CrypterScan Ledger Section ── */
  .tc-ledger-sec {
    background: #f8f9fd;
    border-top: 0;
    padding-block: clamp(2.25rem, 4.5vw, 3.75rem) clamp(3rem, 6vw, 5rem);
  }

  .tc-notice-card {
    display: flex;
    align-items: flex-start;
    gap: 1rem;
    padding: 1.15rem 1.4rem;
    border-radius: 12px;
    background: #ffffff;
    border: 0;
    margin-bottom: 1.75rem;
  }

  .tc-notice-ico {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 999px;
    background: #eff4fb;
    color: var(--deep);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .tc-notice-card strong {
    display: block;
    color: var(--ink);
    font-size: 1rem;
  }

  .tc-notice-card p {
    margin-top: 0.25rem;
    font-size: 0.92rem;
    color: var(--muted);
    line-height: 1.55;
  }

  .tc-notice-card code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.86em;
    padding: 0.08rem 0.35rem;
    border-radius: 5px;
    background: #f1f5fb;
    color: var(--ink);
  }

  .tc-table-card {
    border-radius: 14px;
    background: #ffffff;
    border: 0;
    overflow: hidden;
  }

  .tc-blocks-gap {
    margin-top: 1.75rem;
  }

  .tc-table-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    padding: 1.2rem 1.35rem 1rem;
    border-bottom: 0;
  }

  .tc-kicker-sm {
    font-size: 0.78rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: var(--ink);
  }

  .tc-table-sub {
    margin-top: 0.2rem;
    font-size: 0.88rem;
    color: var(--muted);
  }

  .tc-head-link {
    color: var(--deep);
    font-weight: 700;
    font-size: 0.92rem;
  }

  .tc-head-link:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .tc-filter-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.75rem 1.35rem;
    background: #fbfcfe;
    border-bottom: 0;
  }

  .tc-filter-group {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .tc-chip {
    min-height: 2rem;
    padding: 0.2rem 0.75rem;
    border: 0;
    border-radius: 999px;
    background: #eef3fb;
    color: var(--ink);
    font-size: 0.82rem;
    font-weight: 700;
    text-transform: capitalize;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .tc-chip:hover {
    background: #dce8f9;
  }

  .tc-chip--soft {
    background: #f1f3f7;
    color: var(--muted);
  }

  .tc-chip[aria-pressed='true'] {
    background: #111318;
    color: #ffffff;
  }

  .tc-bottom-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 1.75rem;
  }

  @media (max-width: 980px) {
    .tc-hero-grid {
      grid-template-columns: 1fr;
      gap: 1.5rem;
    }
    .tc-black-grid {
      grid-template-columns: 1fr;
      gap: 1rem;
    }
  }

  @media (max-width: 640px) {
    .tc-search {
      flex-direction: column;
      align-items: stretch;
    }
    .tc-black-card {
      padding: 1.35rem;
    }
    .tc-table-head,
    .tc-filter-bar {
      padding-inline: 1rem;
    }
  }
</style>
