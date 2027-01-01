<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import type { PageData } from './$types';
  import type { ChatBlock, ChatRecord } from '$lib/server/explorerClient';

  export let data: PageData;

  let status = data.status;
  let records: ChatRecord[] = data.records;
  let blocks: ChatBlock[] = data.blocks;
  let activeView: 'records' | 'blocks' = 'records';
  let loading = false;
  let searchQuery = '';
  let searchHint = '';
  let selectedProtocol = 'all';
  let sseState: 'connecting' | 'live' | 'polling' = 'connecting';
  let eventSource: EventSource | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  function shortHash(hash?: string | null, head = 12, tail = 8) {
    if (!hash) return '—';
    if (hash.length <= head + tail) return hash;
    return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
  }

  function formatBytes(bytes?: number) {
    if (!bytes) return '0 B';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(2))} ${sizes[i]}`;
  }

  function formatRelative(dateStr?: string | null) {
    if (!dateStr) return 'unknown';
    const diffSec = Math.max(1, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
    if (diffSec < 60) return `${diffSec}s ago`;
    const m = Math.floor(diffSec / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }

  async function refresh() {
    loading = true;
    try {
      const [sRes, rRes, bRes] = await Promise.all([
        fetch('/api/v1/status'),
        fetch('/api/v1/records?limit=30'),
        fetch('/api/v1/blocks?limit=20')
      ]);
      if (sRes.ok) status = await sRes.json();
      if (rRes.ok) {
        const r = await rRes.json();
        if (Array.isArray(r.records)) records = r.records;
      }
      if (bRes.ok) {
        const b = await bRes.json();
        if (Array.isArray(b.blocks)) blocks = b.blocks;
      }
    } catch {
      // keep existing state
    } finally {
      loading = false;
    }
  }

  async function handleLookup(e: Event) {
    e.preventDefault();
    const q = searchQuery.trim();
    searchHint = '';
    if (!q) return;
    if (q.includes('/')) {
      goto(`/tx/${q.replace(/^\/+/, '')}`);
      return;
    }
    try {
      const res = await fetch(`/api/v1/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const found = await res.json();
        if (Array.isArray(found.results) && found.results.length === 1) {
          goto(`/tx/${found.results[0].ref}`);
          return;
        }
        if (Array.isArray(found.blocks) && found.blocks.length === 1 && (!found.results || found.results.length === 0)) {
          goto(`/block/${found.blocks[0].height}`);
          return;
        }
        if (Array.isArray(found.results) && found.results.length > 0) {
          records = found.results;
          activeView = 'records';
          return;
        }
        if (Array.isArray(found.blocks) && found.blocks.length > 0) {
          blocks = found.blocks;
          activeView = 'blocks';
          return;
        }
        searchHint = `No record or block matched "${q}".`;
      }
    } catch {
      // fall through to client filter
    }
  }

  $: filteredRecords = records.filter((rec) => {
    if (selectedProtocol !== 'all' && rec.protocol?.toUpperCase() !== selectedProtocol) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        rec.ref?.toLowerCase().includes(q) ||
        rec.hash?.toLowerCase().includes(q) ||
        rec.ciphertextHash?.toLowerCase().includes(q) ||
        rec.commitment?.toLowerCase().includes(q) ||
        (rec.channelHash && rec.channelHash.toLowerCase().includes(q)) ||
        String(rec.id) === q
      );
    }
    return true;
  });

  $: filteredBlocks = blocks.filter((b) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return String(b.height).includes(q) || b.hash.toLowerCase().includes(q);
  });

  onMount(() => {
    if (typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource('/api/v1/stream');
        eventSource.addEventListener('open', () => {
          sseState = 'live';
        });
        eventSource.addEventListener('status', (ev) => {
          try {
            status = JSON.parse((ev as MessageEvent).data);
            sseState = 'live';
          } catch {}
        });
        eventSource.addEventListener('record', (ev) => {
          try {
            const rec = JSON.parse((ev as MessageEvent).data) as ChatRecord;
            if (!records.some((r) => r.ref === rec.ref)) {
              records = [rec, ...records].slice(0, 60);
            }
          } catch {}
        });
        eventSource.addEventListener('block', (ev) => {
          try {
            const blk = JSON.parse((ev as MessageEvent).data) as ChatBlock;
            if (!blocks.some((b) => b.height === blk.height)) {
              blocks = [blk, ...blocks].slice(0, 40);
            }
          } catch {}
        });
        eventSource.onerror = () => {
          sseState = 'polling';
        };
      } catch {
        sseState = 'polling';
      }
    } else {
      sseState = 'polling';
    }
    timer = setInterval(refresh, 30000);
  });

  onDestroy(() => {
    if (eventSource) eventSource.close();
    if (timer) clearInterval(timer);
  });
</script>

<svelte:head>
  <title>Explorer (CDCI X11) | CrypterChat</title>
  <meta name="description" content="Live CDCI X11 blockchain explorer for CrypterChat encrypted message commitments." />
</svelte:head>

<div class="explorer-root">
  <div class="container">
    <div class="explorer-top-grid">
      <div>
        <div class="explorer-eyebrow">
          <span class="wallet-dot-pulse" aria-hidden="true"></span>
          ChatScan · CDCI X11 Blockchain Explorer
        </div>
        <div class="cc-muted" style="font-size: 13.5px; margin-bottom: 12px;">
          <strong>CDCI {status?.chain?.chain || 'main'}</strong> (X11) · Height #{status?.height ?? 0} ·
          <span style="text-transform: capitalize;">{status?.status || 'online'}</span>
        </div>
        <h1 style="font-size: clamp(1.9rem, 3.4vw, 2.4rem); font-weight: 800; line-height: 1.18; letter-spacing: -0.02em; margin-bottom: 12px;">
          For the people who value online privacy
        </h1>
        <p class="cc-muted" style="font-size: 14.5px; line-height: 1.65;">
          Every CrypterChat message batch is anchored as a zero-plaintext cryptographic commitment on
          the CDCI X11 chain. Inspect commitments, protocol tags, and block confirmations in real time.
        </p>
      </div>

      <div>
        <form on:submit={handleLookup} style="display: flex; gap: 8px; margin-bottom: 10px;">
          <input
            type="search"
            class="cc-input"
            style="height: 46px; flex: 1;"
            placeholder="Lookup {`{HASH}/{ID}`}, block height, or ciphertext hash..."
            bind:value={searchQuery}
          />
          <button type="submit" class="btn btn-primary" style="height: 46px; padding: 0 18px; border-radius: 10px;">
            Lookup
          </button>
        </form>
        {#if searchHint}
          <div style="font-size: 12.5px; color: #dc2626; margin-bottom: 8px;">{searchHint}</div>
        {/if}

        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; margin-bottom: 16px;">
          <span class="cc-muted" style="display: inline-flex; align-items: center; gap: 6px;">
            <span
              style={`width: 7px; height: 7px; border-radius: 50%; background: ${sseState === 'live' ? '#10b981' : '#f59e0b'}; display: inline-block;`}
            ></span>
            {sseState === 'live' ? 'Live SSE stream connected (/api/v1/stream)' : 'Auto-refreshing stream'}
          </span>
          <button
            type="button"
            style="background: none; border: none; color: #1a73e8; font-weight: 600;"
            disabled={loading}
            on:click={refresh}
          >
            {loading ? 'Refreshing…' : 'Refresh now'}
          </button>
        </div>

        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
          <a href="/chatscan" class="btn btn-primary" style="font-size: 13px; padding: 8px 16px;">
            ChatScan Ingest Lab
          </a>
          <a href="/privacy" class="cc-btn cc-btn--soft" style="font-size: 13px; padding: 8px 16px;">
            Zero-Plaintext Audit
          </a>
          <a href="https://blocks.prysel.com/" target="_blank" rel="noopener noreferrer" class="cc-btn cc-btn--soft" style="font-size: 13px; padding: 8px 16px;">
            blocks.prysel.com ↗
          </a>
        </div>
      </div>
    </div>

    <!-- 3 Metric Cards -->
    <div class="explorer-metrics">
      <div class="explorer-metric-card">
        <div style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b;">
          CDCI Network
        </div>
        <div style="font-size: 26px; font-weight: 800; color: #10b981; margin: 4px 0; text-transform: capitalize;">
          {status?.status || 'Online'}
        </div>
        <div class="cc-muted" style="font-size: 12.5px; margin-bottom: 14px;">
          Height {status?.height ?? 0} on {status?.network || 'cdci-main'}
        </div>
        <div style="display: grid; gap: 6px; font-size: 12.5px;">
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Chain</span><strong style="font-family: var(--font-mono);">CDCI {status?.chain?.chain || 'main'}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Algorithm</span><strong style="font-family: var(--font-mono);">X11 (11 rounds)</strong></div>
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Tip Hash</span><strong style="font-family: var(--font-mono);">{shortHash(status?.tipHash || status?.chain?.bestBlockHash, 8, 6)}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Difficulty</span><strong style="font-family: var(--font-mono);">{status?.chain?.difficulty ? status.chain.difficulty.toFixed(6) : '0.000244'}</strong></div>
        </div>
      </div>

      <div class="explorer-metric-card">
        <div style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b;">
          24H Status
        </div>
        <div style="font-size: 26px; font-weight: 800; margin: 4px 0;">
          {status?.last24h?.records ?? records.length} records
        </div>
        <div class="cc-muted" style="font-size: 12.5px; margin-bottom: 14px;">
          {formatBytes(status?.last24h?.bytes ?? 93573)} ciphertext indexed
        </div>
        <div style="display: grid; gap: 6px; font-size: 12.5px;">
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Anchored on CDCI</span><strong style="font-family: var(--font-mono);">{status?.perRecord?.anchored ?? 0}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Confirmed</span><strong style="font-family: var(--font-mono);">{status?.perRecord?.confirmed ?? 0}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Plaintext Rejected</span><strong style="font-family: var(--font-mono); color: #ef4444;">{status?.perRecord?.rejected ?? 0}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Chainlocked</span><strong style="font-family: var(--font-mono);">{status?.perRecord?.chainlocked ?? 0}</strong></div>
        </div>
      </div>

      <div class="explorer-metric-card">
        <div style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b;">
          Value / TX
        </div>
        <div style="font-size: 26px; font-weight: 800; margin: 4px 0;">
          {formatBytes(status?.perRecord?.averageSizeBytes ?? 2228)}
        </div>
        <div class="cc-muted" style="font-size: 12.5px; margin-bottom: 14px;">
          Average ciphertext size per record
        </div>
        <div style="display: grid; gap: 6px; font-size: 12.5px;">
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Base Fee</span><strong style="font-family: var(--font-mono);">${status?.fee?.baseUsd?.toFixed(2) ?? '21.55'}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Fee Estimate</span><strong style="font-family: var(--font-mono);">${status?.fee?.estimateUsd?.toFixed(2) ?? '25.00'}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Unconfirmed</span><strong style="font-family: var(--font-mono);">{status?.unconfirmed?.count ?? 0}</strong></div>
          <div style="display: flex; justify-content: space-between;"><span class="cc-muted">Throughput</span><strong style="font-family: var(--font-mono);">{status?.throughput?.tps ?? 0} TPS</strong></div>
        </div>
      </div>
    </div>

    <!-- Privacy Notice -->
    <div class="dash-panel" style="margin-top: 28px; border-left: 4px solid #10b981; display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap;">
      <div>
        <div style="font-weight: 700; font-size: 14px; margin-bottom: 4px;">Message content is never indexed</div>
        <p class="cc-muted" style="font-size: 13.5px; margin: 0;">
          Every entry below is referenced as <code>{`{HASH}/{ID}`}</code> and anchored on the CDCI X11 chain via an
          OP_RETURN commitment (<code>CS1</code> + 32 bytes). Plaintext never leaves CrypterChat clients.
        </p>
      </div>
      <a href="/privacy" style="font-size: 13px; font-weight: 700; color: #10b981; white-space: nowrap;">
        Verify privacy contract →
      </a>
    </div>

    <!-- Records & Blocks Switcher -->
    <div class="dash-panel" style="padding: 0; overflow: hidden;">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--line);">
        <div style="display: flex; gap: 8px; align-items: center;">
          <button
            type="button"
            style={`padding: 6px 14px; border-radius: 8px; border: none; font-size: 12.5px; font-weight: 700; background: ${activeView === 'records' ? '#1a73e8' : 'rgba(148,163,184,0.16)'}; color: ${activeView === 'records' ? '#ffffff' : 'inherit'};`}
            on:click={() => (activeView = 'records')}
          >
            Message Records ({filteredRecords.length})
          </button>
          <button
            type="button"
            style={`padding: 6px 14px; border-radius: 8px; border: none; font-size: 12.5px; font-weight: 700; background: ${activeView === 'blocks' ? '#1a73e8' : 'rgba(148,163,184,0.16)'}; color: ${activeView === 'blocks' ? '#ffffff' : 'inherit'};`}
            on:click={() => (activeView = 'blocks')}
          >
            CDCI X11 Blocks ({filteredBlocks.length})
          </button>
        </div>

        {#if activeView === 'records'}
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            {#each ['all', 'C7', 'C7G', 'ETH', 'X11', 'RSE'] as proto}
              <button
                type="button"
                style={`padding: 5px 11px; border-radius: 7px; border: none; font-size: 12px; font-weight: 600; background: ${selectedProtocol === proto ? '#642eff' : 'rgba(148,163,184,0.16)'}; color: ${selectedProtocol === proto ? '#ffffff' : 'inherit'};`}
                on:click={() => (selectedProtocol = proto)}
              >
                {proto === 'all' ? 'All' : proto}
              </button>
            {/each}
          </div>
        {/if}
      </div>

      {#if activeView === 'records'}
        {#if filteredRecords.length === 0}
          <div style="padding: 40px 20px; text-align: center;" class="cc-muted">
            No matching message records found.
          </div>
        {:else}
          {#each filteredRecords as rec}
            <div class="explorer-row">
              <div>
                <a href={`/tx/${rec.ref}`} style="font-family: var(--font-mono); font-size: 13px; font-weight: 600; color: #642eff;">
                  {shortHash(rec.hash, 16, 8)}/{rec.id} ↗
                </a>
                <div class="cc-muted" style="font-size: 12px; margin-top: 2px;">
                  {formatBytes(rec.size)} ciphertext · {formatRelative(rec.receivedAt)}
                </div>
              </div>
              <div>
                <div style="font-size: 13.5px; font-weight: 600;">{rec.protocolLabel || `Protocol ${rec.protocol}`}</div>
                <div class="cc-muted" style="font-size: 12px;">
                  {#if rec.blockHeight != null}
                    <a href={`/block/${rec.blockHeight}`} style="color: #1a73e8; font-weight: 600;">
                      Block #{rec.blockHeight}
                    </a>
                  {:else}
                    Awaiting block
                  {/if}
                </div>
              </div>
              <div>
                <span class={`status-pill status-${rec.status}`}>{rec.status}</span>
              </div>
            </div>
          {/each}
        {/if}
      {:else}
        {#if filteredBlocks.length === 0}
          <div style="padding: 40px 20px; text-align: center;" class="cc-muted">
            No matching CDCI X11 blocks found.
          </div>
        {:else}
          {#each filteredBlocks as blk}
            <a href={`/block/${blk.height}`} class="explorer-row">
              <div>
                <div style="font-family: var(--font-mono); font-size: 13.5px; font-weight: 700; color: #1a73e8;">
                  Block #{blk.height} ↗
                </div>
                <div class="cc-muted" style="font-family: var(--font-mono); font-size: 12px; margin-top: 2px;">
                  {shortHash(blk.hash, 18, 10)}
                </div>
              </div>
              <div>
                <div style="font-size: 13.5px; font-weight: 600;">
                  {blk.recordCount} commitment{blk.recordCount === 1 ? '' : 's'} · {formatBytes(blk.totalBytes)}
                </div>
                <div class="cc-muted" style="font-size: 12px;">
                  X11 PoW · {formatRelative(blk.timestamp)}
                </div>
              </div>
              <div>
                <span class="status-pill status-confirmed">{blk.chainlocked ? 'ChainLocked' : 'Confirmed'}</span>
              </div>
            </a>
          {/each}
        {/if}
      {/if}
    </div>
  </div>
</div>
