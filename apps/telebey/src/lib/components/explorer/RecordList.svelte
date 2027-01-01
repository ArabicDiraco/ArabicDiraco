<script lang="ts">
  import type { ExplorerRecord } from '$lib/server/chatscan';
  import { EXPLORER_BASE, formatBytes, formatRelativeTime, shortHash } from './explorerFormat';

  export let records: ExplorerRecord[] = [];
  export let emptyText = 'No encrypted communication records indexed yet.';

  let copiedRef = '';
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  async function copyRef(ref: string) {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(ref);
      copiedRef = ref;
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        copiedRef = '';
      }, 1600);
    } catch {
      /* ignore */
    }
  }

  function statusTone(status: string): 'ok' | 'warn' | 'bad' {
    if (status === 'confirmed') return 'ok';
    if (status === 'rejected') return 'bad';
    return 'warn';
  }
</script>

{#if records.length === 0}
  <div class="ex-empty">
    <p>{emptyText}</p>
  </div>
{:else}
  <div class="ex-list" role="list">
    {#each records as rec (rec.ref)}
      <div class="ex-row" role="listitem">
        <div class="ex-col-ref">
          <div class="ex-ref-line">
            <a href="{EXPLORER_BASE}/tx/{rec.ref}" class="ex-ref-link" title={rec.ref}>
              <span class="ex-hash">{shortHash(rec.hash, 16, 10)}</span><span class="ex-slash">/{rec.id}</span>
            </a>
            <button
              type="button"
              class="ex-copy-mini"
              aria-label="Copy reference {rec.ref}"
              title="Copy reference"
              on:click={() => copyRef(rec.ref)}
            >
              {#if copiedRef === rec.ref}
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M3.5 8.5 6.5 11.5 12.5 4.5" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              {:else}
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                  <rect x="5.5" y="5.5" width="7.5" height="8.5" rx="1.5" />
                  <path d="M10.5 5.5V3.5A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V10a1.5 1.5 0 0 0 1.5 1.5h2" />
                </svg>
              {/if}
            </button>
          </div>
          <div class="ex-row-sub">
            <span class="ex-num">{formatBytes(rec.size)} ciphertext</span>
            <span class="ex-dot" aria-hidden="true">·</span>
            <span>{formatRelativeTime(rec.receivedAt)}</span>
          </div>
        </div>

        <div class="ex-col-proto">
          <div class="ex-proto-label">{rec.protocolLabel}</div>
          <div class="ex-row-sub">
            {#if rec.blockHeight !== null}
              <a href="{EXPLORER_BASE}/block/{rec.blockHeight}" class="ex-block-link">Block #{rec.blockHeight}</a>
            {:else}
              <span>Awaiting block</span>
            {/if}
          </div>
        </div>

        <div class="ex-col-status">
          <a href="{EXPLORER_BASE}/tx/{rec.ref}" class="ex-alert-pill" data-tone={statusTone(rec.status)}>
            <span class="ex-alert-circle" aria-hidden="true">
              {#if rec.status === 'confirmed'}
                <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                </svg>
              {:else if rec.status === 'rejected'}
                <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" />
                </svg>
              {:else}
                <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="8" cy="8" r="5.5" />
                  <path d="M8 5v3l2 1.2" />
                </svg>
              {/if}
            </span>
            <span class="ex-alert-text">
              <strong>{rec.status}</strong>{#if rec.rejectionReason}<span> &middot; {rec.rejectionReason}</span>{/if}
            </span>
          </a>
        </div>
      </div>
    {/each}
  </div>
{/if}

<style>
  .ex-empty {
    padding: 2.5rem 1.25rem;
    text-align: center;
    color: var(--muted);
    font-size: 0.96rem;
  }

  .ex-list {
    display: grid;
  }

  .ex-row {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 0.75fr) minmax(0, 0.85fr);
    align-items: center;
    gap: 0.85rem 1.5rem;
    padding: 1.05rem 1.35rem;
    border-top: 0;
    border-radius: 10px;
    transition: background-color 120ms ease;
  }

  .ex-row:first-child {
    border-top: 0;
  }

  .ex-row:hover {
    background: #f8fbff;
  }

  .ex-col-ref,
  .ex-col-proto {
    min-width: 0;
    display: grid;
    gap: 0.25rem;
  }

  .ex-ref-line {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
  }

  .ex-ref-link {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--deep);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ex-ref-link:hover {
    color: var(--ink);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .ex-slash {
    color: var(--ink);
    font-weight: 700;
  }

  .ex-copy-mini {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #8292a8;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .ex-copy-mini:hover {
    background: var(--pale);
    color: var(--ink);
  }

  .ex-proto-label {
    font-size: 0.95rem;
    font-weight: 600;
    color: #4f5c72;
  }

  .ex-row-sub {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.84rem;
    color: var(--muted);
  }

  .ex-num {
    font-variant-numeric: tabular-nums;
  }

  .ex-dot {
    color: #a9b6c8;
  }

  .ex-block-link {
    color: var(--ink);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .ex-block-link:hover {
    color: var(--deep);
    text-decoration: underline;
  }

  .ex-col-status {
    display: flex;
    justify-content: flex-end;
  }

  /* Clean flat status indicator (no box, no border, no shadow) */
  .ex-alert-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.25rem 0;
    border-radius: 0;
    background: transparent;
    border: 0;
    box-shadow: none;
    color: var(--ink);
    font-size: 0.88rem;
    transition: opacity 130ms ease;
  }

  .ex-alert-pill:hover {
    opacity: 0.82;
  }

  .ex-alert-circle {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .ex-alert-pill[data-tone='ok'] .ex-alert-circle {
    background: #e6fbf1;
    color: #0ebc6e;
  }

  .ex-alert-pill[data-tone='warn'] .ex-alert-circle {
    background: #fff6e6;
    color: #e68a00;
  }

  .ex-alert-pill[data-tone='bad'] .ex-alert-circle {
    background: #ffeff1;
    color: #e02424;
  }

  .ex-alert-text strong {
    text-transform: capitalize;
    font-weight: 700;
  }

  @media (max-width: 860px) {
    .ex-row {
      grid-template-columns: 1fr;
      gap: 0.65rem;
      padding: 1rem;
    }
    .ex-col-status {
      justify-content: flex-start;
    }
  }
</style>
