<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;
  let copied = false;

  function copyHash() {
    navigator.clipboard?.writeText(data.block.hash);
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }
</script>

<svelte:head>
  <title>Block #{data.block.height} | CDCI X11 Explorer | CrypterChat</title>
</svelte:head>

<div class="explorer-root">
  <div class="container" style="max-width: 960px;">
    <div style="margin-bottom: 18px;">
      <a href="/explorer" style="color: #1a73e8; font-weight: 600; font-size: 14px;">← Back to Explorer</a>
    </div>

    <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 18px;">
      <div>
        <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #1a73e8;">
          CDCI X11 Block
        </div>
        <h1 style="font-size: 1.9rem; font-weight: 800; margin: 2px 0 0;">Block #{data.block.height}</h1>
      </div>
      <div style="display: flex; gap: 8px; align-items: center;">
        <span class="status-pill status-confirmed">{data.block.chainlocked ? 'ChainLocked' : 'Confirmed'}</span>
        <span class="status-pill status-active">X11 PoW</span>
      </div>
    </div>

    <div class="dash-panel" style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
      <code style="font-family: var(--font-mono); font-size: 13px; word-break: break-all;">{data.block.hash}</code>
      <button type="button" class="cc-btn cc-btn--soft" style="padding: 6px 14px; font-size: 12.5px;" on:click={copyHash}>
        {copied ? 'Copied' : 'Copy Block Hash'}
      </button>
    </div>

    <div class="dash-panel">
      <div style="display: grid; gap: 14px; font-size: 14px;">
        <div>
          <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Previous Block Hash</strong>
          <code style="font-family: var(--font-mono); word-break: break-all;">{data.block.previousHash}</code>
        </div>
        <div>
          <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Commitment Merkle Root</strong>
          <code style="font-family: var(--font-mono); word-break: break-all;">{data.block.merkleRoot}</code>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px;">
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Timestamp</strong>
            <span>{new Date(data.block.timestamp).toLocaleString()}</span>
          </div>
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Difficulty</strong>
            <span style="font-family: var(--font-mono);">{data.block.difficulty}</span>
          </div>
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Indexed Records</strong>
            <span>{data.records.length}</span>
          </div>
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Ciphertext Bytes</strong>
            <span>{data.block.totalBytes.toLocaleString('en-US')} bytes</span>
          </div>
        </div>
      </div>
    </div>

    <div class="dash-panel" style="padding: 0; overflow: hidden;">
      <div style="padding: 14px 18px; border-bottom: 1px solid var(--line); font-size: 12.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b;">
        Anchored Message Commitments in Block #{data.block.height}
      </div>
      {#if data.records.length === 0}
        <div style="padding: 28px 18px;" class="cc-muted">No indexed message commitments in this block.</div>
      {:else}
        {#each data.records as rec}
          <a href={`/tx/${rec.ref}`} class="explorer-row">
            <div>
              <div style="font-family: var(--font-mono); font-size: 13px; font-weight: 600; color: #642eff;">
                {rec.hash.slice(0, 18)}…/{rec.id} ↗
              </div>
              <div class="cc-muted" style="font-size: 12px;">{rec.size.toLocaleString('en-US')} bytes · Zero plaintext</div>
            </div>
            <div>
              <div style="font-size: 13.5px; font-weight: 600;">{rec.protocolLabel || rec.protocol}</div>
              <div class="cc-muted" style="font-size: 12px;">{rec.commitment.slice(0, 26)}…</div>
            </div>
            <div>
              <span class={`status-pill status-${rec.status}`}>{rec.status}</span>
            </div>
          </a>
        {/each}
      {/if}
    </div>
  </div>
</div>
