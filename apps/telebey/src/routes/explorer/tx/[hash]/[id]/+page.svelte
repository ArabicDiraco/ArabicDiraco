<script lang="ts">
  import {
    EXPLORER_BASE,
    formatBytes,
    formatDecimal,
    formatNumber,
    formatRelativeTime,
    formatTimestamp,
    shortHash
  } from '$lib/components/explorer/explorerFormat';
  import type { PageData } from './$types';

  export let data: PageData;

  let copied = false;
  let showJson = false;

  async function copyReference() {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(data.record.ref);
      copied = true;
      setTimeout(() => {
        copied = false;
      }, 1600);
    } catch {
      /* ignore */
    }
  }

  $: rec = data.record;
  $: tone = rec.status === 'confirmed' ? 'ok' : rec.status === 'rejected' ? 'bad' : 'warn';
</script>

<svelte:head>
  <title>Record #{rec.id} | TeleChain Explorer | Telebey</title>
  <meta
    name="description"
    content="Encrypted communication record {rec.ref} on the TeleChain Block Explorer. Content is end-to-end encrypted and never stored."
  />
</svelte:head>

<!-- CrypterScan-inspired TX detail page inside Telebey main navbar & footer -->
<section class="tx-page">
  <div class="tb-container">
    <div class="tx-head-grid">
      <div class="tx-head-left">
        <nav class="tx-crumbs" aria-label="Breadcrumb">
          <a href={EXPLORER_BASE} class="tx-home-ico" aria-label="TeleChain home">
            <svg viewBox="0 0 20 20" width="15" height="15" fill="currentColor" aria-hidden="true">
              <path d="M10 2.5 2.5 9h2v8h4.2v-5h2.6v5h4.2V9h2L10 2.5Z" />
            </svg>
          </a>
          <span class="tx-sep" aria-hidden="true">/</span>
          <a href={EXPLORER_BASE}>Records</a>
          <span class="tx-sep" aria-hidden="true">/</span>
          <span aria-current="page">#{formatNumber(rec.id)}</span>
        </nav>

        <h1>Communication record</h1>
      </div>

      <div class="tx-head-right">
        <div class="tx-alert-card" data-tone={tone}>
          <span class="tx-alert-circle" aria-hidden="true">
            {#if rec.status === 'confirmed'}
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
              </svg>
            {:else if rec.status === 'rejected'}
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" />
              </svg>
            {:else}
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="8" cy="8" r="5.5" />
                <path d="M8 5v3l2 1.2" />
              </svg>
            {/if}
          </span>
          <span class="tx-alert-text">
            <strong>{rec.status}</strong>{#if rec.rejectionReason}<span> &middot; {rec.rejectionReason}</span>{/if}
          </span>
        </div>

        <form class="tx-search" action="{EXPLORER_BASE}/search" method="get" role="search">
          <label class="sr-only" for="tx-search-input">Search TeleChain Explorer</label>
          <input
            id="tx-search-input"
            name="q"
            type="search"
            autocomplete="off"
            spellcheck="false"
            placeholder={'Search by {HASH}/{ID-number}, record hash, block hash or height'}
          />
          <button type="submit">Search</button>
        </form>

        <div class="tx-head-actions">
          <button type="button" class="tx-pill-btn" on:click={() => (showJson = !showJson)}>
            {showJson ? 'Hide raw JSON' : 'Inspect JSON'}
          </button>
          <a
            href="{EXPLORER_BASE}/api/v1/records/{rec.ref}"
            target="_blank"
            rel="noopener noreferrer"
            class="tx-pill-btn"
          >
            Open API JSON ↗
          </a>
          {#if rec.blockHeight !== null}
            <a href="{EXPLORER_BASE}/block/{rec.blockHeight}" class="tx-pill-btn tx-pill-btn--dark">
              Block #{rec.blockHeight}
            </a>
          {/if}
        </div>
      </div>
    </div>

    <!-- Black Explorer Reference Showcase -->
    <div class="tx-ref-dark">
      <div class="tx-ref-top">
        <span class="tx-ref-kicker">EXPLORER REFERENCE</span>
        <span class="tx-ref-tag">End-to-end encrypted · Verified digest</span>
      </div>
      <div class="tx-ref-code">{rec.ref}</div>
      <div class="tx-ref-bottom">
        <button type="button" class="tx-copy-btn" on:click={copyReference}>
          {copied ? 'Copied reference' : 'Copy reference'}
        </button>
        <span class="tx-ref-meta">
          {rec.protocolLabel} · {formatBytes(rec.size)} · {formatRelativeTime(rec.receivedAt)}
        </span>
      </div>
    </div>

    {#if showJson}
      <div class="tx-json-panel">
        <div class="tx-json-head">Raw TeleChain TX Record JSON</div>
        <pre>{JSON.stringify(rec, null, 2)}</pre>
      </div>
    {/if}

    <!-- CrypterScan Floating Lock Notice -->
    <div class="tx-notice-card">
      <div class="tx-notice-ico" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      </div>
      <div>
        <strong>Content is not viewable</strong>
        <p>
          This communication is end-to-end encrypted on user devices. TeleChain stores only the cryptographic digest and routing metadata below—never the raw ciphertext or plaintext.
        </p>
      </div>
    </div>

    <!-- CrypterScan Structured Detail Table -->
    <div class="tx-detail-card">
      <dl class="tx-detail-grid">
        <div class="tx-detail-row">
          <dt>Reference</dt>
          <dd class="tx-mono">{rec.ref}</dd>
        </div>

        <div class="tx-detail-row">
          <dt>Record hash (X11)</dt>
          <dd class="tx-mono">{rec.hash}</dd>
        </div>

        <div class="tx-detail-row">
          <dt>ID number</dt>
          <dd class="tx-num">{formatNumber(rec.id)}</dd>
        </div>

        <div class="tx-detail-row">
          <dt>Status</dt>
          <dd class="tx-cap">{rec.status}</dd>
        </div>

        {#if rec.rejectionReason}
          <div class="tx-detail-row">
            <dt>Rejection reason</dt>
            <dd class="tx-mono tx-err">{rec.rejectionReason}</dd>
          </div>
        {/if}

        <div class="tx-detail-row">
          <dt>Ciphertext digest</dt>
          <dd class="tx-mono">{rec.ciphertextHash}</dd>
        </div>

        <div class="tx-detail-row">
          <dt>Ciphertext size</dt>
          <dd class="tx-num">{formatBytes(rec.size)} ({formatNumber(rec.size)} bytes)</dd>
        </div>

        <div class="tx-detail-row">
          <dt>Protocol</dt>
          <dd>{rec.protocolLabel} ({rec.protocol})</dd>
        </div>

        <div class="tx-detail-row">
          <dt>Channel</dt>
          <dd>
            {#if rec.channelHash}
              <a href="{EXPLORER_BASE}/search?q={rec.channelHash}" class="tx-mono tx-link">{rec.channelHash}</a>
            {:else}
              <span class="tx-muted">Not disclosed</span>
            {/if}
          </dd>
        </div>

        <div class="tx-detail-row">
          <dt>Fee</dt>
          <dd class="tx-num">{formatDecimal(rec.fee, 8)}</dd>
        </div>

        <div class="tx-detail-row">
          <dt>Client version</dt>
          <dd>{rec.appVersion ?? 'Not disclosed'}</dd>
        </div>

        <div class="tx-detail-row">
          <dt>Received</dt>
          <dd>{formatTimestamp(rec.receivedAt)} ({formatRelativeTime(rec.receivedAt)})</dd>
        </div>

        <div class="tx-detail-row">
          <dt>Confirmed</dt>
          <dd>
            {#if rec.confirmedAt}
              {formatTimestamp(rec.confirmedAt)} ({formatRelativeTime(rec.confirmedAt)})
            {:else}
              <span class="tx-muted">Awaiting the next sealed block</span>
            {/if}
          </dd>
        </div>

        <div class="tx-detail-row">
          <dt>Block</dt>
          <dd>
            {#if rec.blockHeight !== null}
              <a href="{EXPLORER_BASE}/block/{rec.blockHeight}" class="tx-link tx-num">#{rec.blockHeight}</a>
              {#if rec.blockHash}
                <span class="tx-mono tx-muted"> {shortHash(rec.blockHash, 14, 10)}</span>
              {/if}
            {:else}
              <span class="tx-muted">Pending</span>
            {/if}
          </dd>
        </div>

        <div class="tx-detail-row">
          <dt>Index in block</dt>
          <dd class="tx-num">{rec.indexInBlock === null ? '—' : formatNumber(rec.indexInBlock)}</dd>
        </div>

        <div class="tx-detail-row">
          <dt>Commitment</dt>
          <dd class="tx-mono">{rec.commitment}</dd>
        </div>

        <div class="tx-detail-row">
          <dt>Content</dt>
          <dd>
            <span class="tx-encrypted-tag">End-to-end encrypted · not stored</span>
          </dd>
        </div>
      </dl>
    </div>
  </div>
</section>

<style>
  .tx-page {
    background: #ffffff;
    padding-block: clamp(2rem, 4.5vw, 3.5rem) clamp(3rem, 6vw, 5rem);
  }

  .tx-head-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    gap: 1.75rem 3rem;
    align-items: start;
    margin-bottom: 2.25rem;
  }

  .tx-kicker {
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--muted);
  }

  .tx-crumbs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.9rem;
    font-size: 0.9rem;
    color: var(--muted);
  }

  .tx-crumbs a {
    color: var(--ink);
    font-weight: 600;
  }

  .tx-crumbs a:hover {
    color: var(--deep);
    text-decoration: underline;
  }

  .tx-home-ico {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 7px;
    background: #f1f5fb;
  }

  .tx-sep {
    color: #c1ccdc;
  }

  .tx-head-left h1 {
    margin-top: 1.1rem;
    font-size: clamp(2rem, 3.8vw, 2.9rem);
    line-height: 1.08;
    color: var(--ink);
  }

  .tx-head-right {
    display: grid;
    gap: 1rem;
  }

  .tx-alert-card {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    width: fit-content;
    padding: 0.25rem 0;
    border-radius: 0;
    background: transparent;
    border: 0;
    box-shadow: none;
    font-size: 0.94rem;
    color: var(--ink);
  }

  .tx-alert-circle {
    width: 38px;
    height: 38px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .tx-alert-card[data-tone='ok'] .tx-alert-circle {
    background: #e6fbf1;
    color: #0ebc6e;
  }

  .tx-alert-card[data-tone='warn'] .tx-alert-circle {
    background: #fff6e6;
    color: #e68a00;
  }

  .tx-alert-card[data-tone='bad'] .tx-alert-circle {
    background: #ffeff1;
    color: #e02424;
  }

  .tx-alert-text strong {
    text-transform: capitalize;
  }

  .tx-search {
    display: flex;
    gap: 0.55rem;
  }

  .tx-search input {
    flex: 1;
    min-width: 0;
    min-height: 2.85rem;
    padding: 0.5rem 1rem;
    border: 1.5px solid #d8e1ee;
    border-radius: 999px;
    font-size: 0.92rem;
  }

  .tx-search input:focus {
    outline: none;
    border-color: #111318;
  }

  .tx-search button {
    flex: none;
    min-height: 2.85rem;
    padding: 0 1.25rem;
    border: 0;
    border-radius: 999px;
    background: #111318;
    color: #ffffff;
    font-weight: 700;
    font-size: 0.9rem;
  }

  .tx-head-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .tx-pill-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 2.65rem;
    padding: 0.45rem 1.15rem;
    border: 1.5px solid #e1e7f0;
    border-radius: 999px;
    background: #ffffff;
    color: var(--ink);
    font-size: 0.88rem;
    font-weight: 700;
    transition: background-color 130ms ease, border-color 130ms ease, color 130ms ease;
  }

  .tx-pill-btn:hover {
    background: #f3f6fb;
    border-color: #cbd6e6;
  }

  .tx-pill-btn--dark {
    background: #111318;
    border-color: #111318;
    color: #ffffff;
  }

  .tx-pill-btn--dark:hover {
    background: var(--deep);
    border-color: var(--deep);
    color: #ffffff;
  }

  /* ── Clean White Reference Card (no border, no shadow) ── */
  .tx-ref-dark {
    padding: 1.45rem 1.55rem;
    border-radius: 14px;
    background: #f8fafd;
    border: 0;
    color: var(--ink);
    display: grid;
    gap: 0.85rem;
    margin-bottom: 1.5rem;
  }

  .tx-ref-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .tx-ref-kicker {
    font-size: 0.76rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--muted);
  }

  .tx-ref-tag {
    padding: 0.22rem 0.7rem;
    border-radius: 999px;
    background: #e6fbf1;
    color: #0c6b50;
    font-size: 0.78rem;
    font-weight: 700;
  }

  .tx-ref-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: clamp(0.95rem, 1.6vw, 1.12rem);
    font-weight: 700;
    color: var(--ink);
    overflow-wrap: anywhere;
    padding: 0.9rem 1.05rem;
    border-radius: 10px;
    background: #ffffff;
    border: 0;
  }

  .tx-ref-bottom {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .tx-copy-btn {
    padding: 0.45rem 1.05rem;
    border: 0;
    border-radius: 999px;
    background: #ffffff;
    color: var(--ink);
    font-size: 0.85rem;
    font-weight: 700;
    transition: background-color 130ms ease;
  }

  .tx-copy-btn:hover {
    background: #eef4fc;
  }

  .tx-ref-meta {
    font-size: 0.86rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .tx-json-panel {
    margin-bottom: 1.5rem;
    border-radius: 12px;
    background: #f8fafd;
    border: 0;
    overflow: hidden;
  }

  .tx-json-head {
    padding: 0.7rem 1rem;
    border-bottom: 0;
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--muted);
  }

  .tx-json-panel pre {
    margin: 0;
    padding: 1rem;
    overflow-x: auto;
    color: var(--ink);
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.82rem;
    line-height: 1.55;
  }

  /* ── Notice Card (flat, no border, no shadow) ── */
  .tx-notice-card {
    display: flex;
    align-items: flex-start;
    gap: 1rem;
    padding: 1.15rem 1.4rem;
    border-radius: 12px;
    background: #f8fafd;
    border: 0;
    margin-bottom: 1.75rem;
  }

  .tx-notice-ico {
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

  .tx-notice-card strong {
    display: block;
    color: var(--ink);
    font-size: 0.98rem;
  }

  .tx-notice-card p {
    margin-top: 0.25rem;
    font-size: 0.92rem;
    color: var(--muted);
    line-height: 1.55;
  }

  /* ── Detail Table (no gray lines) ── */
  .tx-detail-card {
    border: 0;
    border-radius: 14px;
    background: #ffffff;
    overflow: hidden;
  }

  .tx-detail-grid {
    margin: 0;
    display: grid;
  }

  .tx-detail-row {
    display: grid;
    grid-template-columns: 14.5rem minmax(0, 1fr);
    gap: 0.45rem 1.5rem;
    align-items: baseline;
    padding: 0.85rem 1.25rem;
    border-top: 0;
  }

  .tx-detail-row:first-child {
    border-top: 0;
  }

  .tx-detail-row dt {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--muted);
  }

  .tx-detail-row dd {
    margin: 0;
    font-size: 0.95rem;
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .tx-mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.86rem !important;
  }

  .tx-num {
    font-variant-numeric: tabular-nums;
  }

  .tx-cap {
    text-transform: capitalize;
    font-weight: 700;
  }

  .tx-err {
    color: var(--error) !important;
  }

  .tx-muted {
    color: var(--muted);
  }

  .tx-link {
    color: var(--deep);
    font-weight: 600;
  }

  .tx-link:hover {
    text-decoration: underline;
  }

  .tx-encrypted-tag {
    display: inline-flex;
    align-items: center;
    padding: 0.25rem 0.75rem;
    border-radius: 999px;
    background: #111318;
    color: #ffffff;
    font-size: 0.82rem;
    font-weight: 700;
  }

  @media (max-width: 900px) {
    .tx-head-grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 720px) {
    .tx-search {
      flex-direction: column;
      align-items: stretch;
    }
    .tx-detail-row {
      grid-template-columns: 1fr;
      padding: 0.85rem 1rem;
    }
    .tx-ref-dark {
      padding: 1.2rem 1rem;
    }
  }
</style>
