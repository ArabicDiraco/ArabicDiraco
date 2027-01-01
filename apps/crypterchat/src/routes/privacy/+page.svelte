<script lang="ts">
  const forbiddenFields = [
    'content',
    'body',
    'text',
    'message',
    'plaintext',
    'payload',
    'data',
    'ciphertext',
    'subject',
    'preview',
    'attachment'
  ];

  let testing = false;
  let testResult: { status: number; body: Record<string, unknown> } | null = null;

  async function testPlaintextGuard() {
    testing = true;
    testResult = null;
    try {
      const res = await fetch('/api/v1/records', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ciphertextHash: 'a'.repeat(64),
          size: 128,
          protocol: 'C7',
          plaintext: 'This secret message MUST be rejected by ChatScan'
        })
      });
      const body = await res.json();
      testResult = { status: res.status, body };
    } catch {
      testResult = { status: 0, body: { error: 'network_error' } };
    } finally {
      testing = false;
    }
  }
</script>

<svelte:head>
  <title>Zero-Plaintext Privacy Contract | CrypterChat</title>
  <meta
    name="description"
    content="Verify CrypterChat's zero-plaintext contract, Curve25519 + AES-256-GCM encryption, and CDCI X11 CS1 commitment formula."
  />
</svelte:head>

<div class="dash-page-root">
  <div class="dash-banner">
    <div class="dash-banner-inner">
      <div class="dash-banner-lbl">Cryptographic Transparency</div>
      <h1>Zero-Plaintext Privacy Contract</h1>
      <p>
        CrypterChat encrypts messages on-device using Curve25519 + AES-256-GCM. Our ChatScan
        explorer and ingest API reject any request carrying message content at the HTTP boundary.
      </p>
    </div>
  </div>

  <div class="dash-content" style="max-width: 960px;">
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-bottom: 24px;">
      <div class="dash-panel" style="margin: 0;">
        <div style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; color: #10b981;">1. Client-Side E2EE</div>
        <h2 style="font-size: 17px; font-weight: 800; margin: 6px 0;">X25519 + AES-256-GCM</h2>
        <p class="cc-muted" style="font-size: 13.5px; margin: 0;">
          Mobile (<code>mainapp</code>) and SDK (<code>@crypterchat/chatscan-sdk</code>) clients derive per-peer shared secrets locally. Private keys never leave your device keystore.
        </p>
      </div>

      <div class="dash-panel" style="margin: 0;">
        <div style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; color: #1a73e8;">2. CS1 Commitment</div>
        <h2 style="font-size: 17px; font-weight: 800; margin: 6px 0;">35-Byte OP_RETURN</h2>
        <p class="cc-muted" style="font-size: 13.5px; margin: 0;">
          Only a 32-byte double-SHA256 digest prefixed with <code>CS1</code> is anchored to CDCI X11. Even with full chain access, original message bytes cannot be reconstructed.
        </p>
      </div>

      <div class="dash-panel" style="margin: 0;">
        <div style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; color: #ef4444;">3. Boundary Guard</div>
        <h2 style="font-size: 17px; font-weight: 800; margin: 6px 0;">HTTP 400 content_rejected</h2>
        <p class="cc-muted" style="font-size: 13.5px; margin: 0;">
          Any POST to <code>/api/v1/records</code> or <code>/api/v1/anchor-payload</code> containing disallowed content keys is blocked immediately before storage.
        </p>
      </div>
    </div>

    <div class="dash-panel">
      <h2 style="font-size: 18px; font-weight: 800; margin-bottom: 8px;">Deterministic Commitment Formula</h2>
      <pre class="md-pre"><code>commitment = sha256d("chatscan/1:" + chainId + "|" + ciphertextHash + "|" + size + "|" + protocol + "|" + channelHash + "|" + nonce)
opReturn   = 0x6a 0x23 || ASCII("CS1") || commitment   // 35 bytes total</code></pre>
      <p class="cc-muted" style="font-size: 13.5px; margin: 10px 0 0;">
        Permitted metadata fields on <code>POST /api/v1/records</code>: <code>ciphertextHash</code>, <code>size</code>, <code>protocol</code> (<code>C7</code>, <code>C7G</code>, <code>ETH</code>, <code>X11</code>, <code>RSE</code>), <code>channelHash</code>, <code>nonce</code>, <code>fee</code>, <code>appVersion</code>, <code>anchorTxid</code>.
      </p>
    </div>

    <div class="dash-panel">
      <h2 style="font-size: 18px; font-weight: 800; margin-bottom: 8px;">Blocked Payload Fields (Always Rejected)</h2>
      <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px;">
        {#each forbiddenFields as field}
          <code style="padding: 5px 10px; border-radius: 8px; background: rgba(239, 68, 68, 0.1); color: #dc2626; font-weight: 700; font-size: 12.5px;">
            {field}
          </code>
        {/each}
      </div>

      <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
        <button type="button" class="btn btn-primary" disabled={testing} on:click={testPlaintextGuard}>
          {testing ? 'Testing /api/v1/records…' : 'Live Test: Send Disallowed Plaintext Field'}
        </button>
        <a href="/explorer" class="cc-btn cc-btn--soft">Open Live Explorer →</a>
      </div>

      {#if testResult}
        <div
          style={`margin-top: 16px; padding: 14px; border-radius: 12px; border: 1px solid ${testResult.status === 400 ? '#10b981' : '#ef4444'}; background: ${testResult.status === 400 ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)'};`}
        >
          <div style="font-weight: 800; font-size: 13.5px; margin-bottom: 8px;">
            {testResult.status === 400
              ? 'PASS — Server returned HTTP 400 content_rejected'
              : `Unexpected status: HTTP ${testResult.status}`}
          </div>
          <pre class="md-pre" style="margin: 0;"><code>{JSON.stringify(testResult.body, null, 2)}</code></pre>
        </div>
      {/if}
    </div>
  </div>
</div>
