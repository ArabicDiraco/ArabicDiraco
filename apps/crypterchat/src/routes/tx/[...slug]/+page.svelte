<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;
  let copied = '';

  function copyText(value: string, label: string) {
    navigator.clipboard?.writeText(value);
    copied = label;
    setTimeout(() => {
      if (copied === label) copied = '';
    }, 2000);
  }

  function downloadProof() {
    const proof = {
      schema: 'chatscan/1',
      record: data.record,
      opReturn: data.opReturn,
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(proof, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crypterchat-proof-${data.record.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

<svelte:head>
  <title>TX {data.record.ref} | CrypterChat Explorer</title>
</svelte:head>

<div class="explorer-root">
  <div class="container" style="max-width: 940px;">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; gap: 12px; flex-wrap: wrap;">
      <a href="/explorer" style="color: #1a73e8; font-weight: 600; font-size: 14px;">← Back to Explorer</a>
      <button type="button" class="cc-btn cc-btn--soft" style="padding: 6px 14px; font-size: 12.5px;" on:click={downloadProof}>
        Download Proof (.json)
      </button>
    </div>

    <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 18px;">
      <div>
        <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #642eff;">
          Zero-Plaintext Record #{data.record.id}
        </div>
        <h1 style="font-size: 1.75rem; font-weight: 800; margin: 2px 0 0;">Encrypted Message Commitment</h1>
      </div>
      <div style="display: flex; gap: 8px; align-items: center;">
        <span class={`status-pill status-${data.record.status}`}>{data.record.status}</span>
        {#if data.record.anchor?.finality}
          <span class="status-pill status-active">{data.record.anchor.finality}</span>
        {/if}
      </div>
    </div>

    <div class="dash-panel" style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
      <code style="font-family: var(--font-mono); font-size: 13px; word-break: break-all;">{data.record.ref}</code>
      <button type="button" class="cc-btn cc-btn--soft" style="padding: 6px 14px; font-size: 12.5px;" on:click={() => copyText(data.record.ref, 'ref')}>
        {copied === 'ref' ? 'Copied' : 'Copy Ref'}
      </button>
    </div>

    <div class="dash-panel">
      <div style="display: grid; gap: 14px; font-size: 14px;">
        <div>
          <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Commitment (CS1)</strong>
          <code style="font-family: var(--font-mono); word-break: break-all;">{data.record.commitment}</code>
        </div>
        <div>
          <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Ciphertext SHA-256 Digest</strong>
          <code style="font-family: var(--font-mono); word-break: break-all;">{data.record.ciphertextHash}</code>
        </div>
        {#if data.record.channelHash}
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Channel Hash (Pseudonymous)</strong>
            <code style="font-family: var(--font-mono); word-break: break-all;">{data.record.channelHash}</code>
          </div>
        {/if}
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px;">
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Protocol</strong>
            <span>{data.record.protocolLabel || data.record.protocol}</span>
          </div>
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Payload Size</strong>
            <span>{data.record.size.toLocaleString()} bytes (E2EE)</span>
          </div>
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Block Height</strong>
            {#if data.record.blockHeight != null}
              <a href={`/block/${data.record.blockHeight}`} style="color: #1a73e8; font-weight: 700;">
                Block #{data.record.blockHeight} →
              </a>
            {:else}
              <span>Awaiting confirmation</span>
            {/if}
          </div>
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Received At</strong>
            <span>{new Date(data.record.receivedAt).toLocaleString()}</span>
          </div>
        </div>
        {#if data.record.blockHash}
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">Block Hash</strong>
            <code style="font-family: var(--font-mono); word-break: break-all;">{data.record.blockHash}</code>
          </div>
        {/if}
        {#if data.record.anchor?.txid}
          <div>
            <strong class="cc-muted" style="display: block; font-size: 11.5px; text-transform: uppercase;">CDCI Anchor TXID</strong>
            <code style="font-family: var(--font-mono); word-break: break-all;">{data.record.anchor.txid}</code>
          </div>
        {/if}
      </div>
    </div>

    <div class="dash-panel" style="border-left: 4px solid #10b981;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 10px;">
        <div>
          <div style="font-weight: 800; font-size: 15px;">CDCI OP_RETURN Anchor Script ({data.opReturn.byteLength} bytes)</div>
          <div class="cc-muted" style="font-size: 12.5px;">Prefix <code>CS1</code> (0x435331) + 32-byte double-SHA256 commitment</div>
        </div>
        <button type="button" class="cc-btn cc-btn--soft" style="padding: 5px 12px; font-size: 12px;" on:click={() => copyText(data.opReturn.scriptHex, 'script')}>
          {copied === 'script' ? 'Copied' : 'Copy Script Hex'}
        </button>
      </div>
      <code style="display: block; font-family: var(--font-mono); font-size: 12.5px; word-break: break-all; padding: 12px; border-radius: 10px; background: rgba(15, 23, 42, 0.06);">
        {data.opReturn.scriptHex}
      </code>
      <p class="cc-muted" style="font-size: 12.5px; margin: 10px 0 0;">
        Plaintext Indexed: <strong>No</strong> — only irreversible hashes and byte counts are stored.
      </p>
    </div>
  </div>
</div>
