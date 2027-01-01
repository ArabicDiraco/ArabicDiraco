<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import type { PageData } from './$types';
  import type { ChatRecord } from '$lib/server/explorerClient';
  import { connectWalletConnect } from '$lib/walletAuth';

  export let data: PageData;

  let status = data.status;
  let recentRecords: ChatRecord[] = data.records;
  let connecting = false;
  let errorMsg = '';
  let sseLive = false;
  let es: EventSource | null = null;

  // Interactive Ingest & Anchor Lab state
  let sampleLabel = 'encrypted-envelope-demo';
  let protocol: 'C7' | 'C7G' | 'ETH' | 'X11' | 'RSE' = 'C7';
  let payloadSize = 2048;
  let labBusy = false;
  let labResult: { ok: boolean; title: string; ref?: string; body: unknown } | null = null;

  async function sha256BrowserHex(input: string): Promise<string> {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async function connectWC() {
    if (connecting) return;
    connecting = true;
    errorMsg = '';
    try {
      const addr = await connectWalletConnect();
      if (addr) await invalidateAll();
    } catch (e: unknown) {
      errorMsg = e instanceof Error ? e.message : 'WalletConnect failed.';
    } finally {
      connecting = false;
    }
  }

  async function previewAnchor() {
    labBusy = true;
    labResult = null;
    try {
      const ciphertextHash = await sha256BrowserHex(`${sampleLabel}:${Date.now()}`);
      const channelHash = await sha256BrowserHex(`channel:${data.user?.id || 'demo'}`);
      const res = await fetch('/api/v1/anchor-payload', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ciphertextHash, size: Number(payloadSize) || 1024, protocol, channelHash })
      });
      const body = await res.json();
      labResult = {
        ok: res.ok,
        title: res.ok ? 'Computed CS1 OP_RETURN Anchor Payload' : `Anchor Error (${res.status})`,
        body
      };
    } catch {
      labResult = { ok: false, title: 'Request failed', body: { error: 'network_error' } };
    } finally {
      labBusy = false;
    }
  }

  async function submitTestDigest() {
    if (!data.apiKey) {
      labResult = {
        ok: false,
        title: 'API Key Required',
        body: { message: 'Generate your Server Hub API key on /api/key first, then test ingest here.' }
      };
      return;
    }
    labBusy = true;
    labResult = null;
    try {
      const ciphertextHash = await sha256BrowserHex(`${sampleLabel}:${Date.now()}:${Math.random()}`);
      const channelHash = await sha256BrowserHex(`channel:${data.user?.id || 'node'}`);
      const res = await fetch('/api/v1/records', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${data.apiKey.key}`
        },
        body: JSON.stringify({
          ciphertextHash,
          size: Number(payloadSize) || 1024,
          protocol,
          channelHash,
          appVersion: '2.0.14'
        })
      });
      const body = await res.json();
      labResult = {
        ok: res.ok,
        title: res.ok ? `Indexed Commitment #${body.record?.id}` : `Ingest Rejected (${res.status})`,
        ref: body.ref,
        body
      };
      if (res.ok) await invalidateAll();
    } catch {
      labResult = { ok: false, title: 'Network error', body: { error: 'network_error' } };
    } finally {
      labBusy = false;
    }
  }

  async function testPlaintextBlock() {
    labBusy = true;
    labResult = null;
    try {
      const res = await fetch('/api/v1/records', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ciphertextHash: 'b'.repeat(64),
          size: 256,
          protocol: 'C7',
          message: 'Forbidden plaintext test payload'
        })
      });
      const body = await res.json();
      labResult = {
        ok: res.status === 400,
        title:
          res.status === 400
            ? 'Zero-Plaintext Guard Active (HTTP 400 content_rejected)'
            : `Unexpected HTTP ${res.status}`,
        body
      };
    } finally {
      labBusy = false;
    }
  }

  onMount(() => {
    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/api/v1/stream');
      es.addEventListener('open', () => (sseLive = true));
      es.addEventListener('status', (ev) => {
        try {
          status = JSON.parse((ev as MessageEvent).data);
          sseLive = true;
        } catch {}
      });
      es.addEventListener('record', (ev) => {
        try {
          const rec = JSON.parse((ev as MessageEvent).data) as ChatRecord;
          if (!recentRecords.some((r) => r.ref === rec.ref)) {
            recentRecords = [rec, ...recentRecords].slice(0, 12);
          }
        } catch {}
      });
    }
  });

  onDestroy(() => {
    if (es) es.close();
  });
</script>

<svelte:head>
  <title>ChatScan Telemetry | CrypterChat</title>
</svelte:head>

<div class="dash-page-root">
  <div class="dash-banner">
    <div class="dash-banner-inner">
      <div class="dash-banner-lbl">Security &amp; Traffic Monitoring</div>
      <h1>ChatScan Telemetry</h1>
      <p>Real-time payload commitment telemetry, zero-plaintext guard enforcement, and interactive CS1 anchor testing.</p>
    </div>
  </div>

  <div class="dash-subnav">
    <div class="dash-subnav-inner">
      <a href="/api/key" class="dash-tab">API Keys</a>
      <a href="/server" class="dash-tab">Own Server Setup</a>
      <a href="/chatscan" class="dash-tab active">ChatScan Telemetry</a>
      <a href="/explorer" class="dash-tab">CDCI Explorer ↗</a>
    </div>
  </div>

  <div class="dash-content">
    {#if !data.user}
      <div class="dash-panel" style="text-align: center; padding: 48px 24px;">
        <h2 style="font-size: 20px; font-weight: 800; margin-bottom: 8px;">Connect Wallet</h2>
        <p class="cc-muted" style="max-width: 44ch; margin: 0 auto 20px;">
          Connect your Web3 wallet via WalletConnect to access ChatScan telemetry and the live commitment ingest lab.
        </p>
        {#if errorMsg}
          <p style="color: #dc2626; font-size: 13.5px; margin-bottom: 12px;">{errorMsg}</p>
        {/if}
        <button type="button" class="btn btn-primary" disabled={connecting} on:click={connectWC}>
          {connecting ? 'Opening WalletConnect…' : 'Connect Wallet'}
        </button>
      </div>
    {:else}
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 16px; margin-bottom: 24px;">
        <div class="dash-panel" style="margin: 0;">
          <div class="cc-muted" style="font-size: 12px; font-weight: 700; text-transform: uppercase;">CDCI Chain Status</div>
          <div style="font-size: 24px; font-weight: 800; color: #10b981; margin-top: 6px; text-transform: capitalize;">{status.status}</div>
          <div class="cc-muted" style="font-size: 12.5px;">{status.network} · {sseLive ? 'Live SSE' : 'Connected'}</div>
        </div>
        <div class="dash-panel" style="margin: 0;">
          <div class="cc-muted" style="font-size: 12px; font-weight: 700; text-transform: uppercase;">24h Indexed Records</div>
          <div style="font-size: 24px; font-weight: 800; margin-top: 6px;">{status.last24h?.records ?? 0}</div>
          <div class="cc-muted" style="font-size: 12.5px;">Zero plaintext stored</div>
        </div>
        <div class="dash-panel" style="margin: 0;">
          <div class="cc-muted" style="font-size: 12px; font-weight: 700; text-transform: uppercase;">Plaintext Rejections</div>
          <div style="font-size: 24px; font-weight: 800; color: #ef4444; margin-top: 6px;">{status.perRecord?.rejected ?? 0}</div>
          <div class="cc-muted" style="font-size: 12.5px;">HTTP 400 content_rejected</div>
        </div>
        <div class="dash-panel" style="margin: 0;">
          <div class="cc-muted" style="font-size: 12px; font-weight: 700; text-transform: uppercase;">Connected Identity</div>
          <div style="font-size: 17px; font-weight: 800; margin-top: 8px; font-family: var(--font-mono);">{data.user.displayName}</div>
          <div class="cc-muted" style="font-size: 12.5px;">{data.apiKey ? 'Ingest key active' : 'No key generated yet'}</div>
        </div>
      </div>

      <!-- Interactive Ingest & OP_RETURN Anchor Lab -->
      <div class="dash-panel">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px;">
          <div>
            <h2 style="font-size: 18px; font-weight: 800; margin: 0;">Zero-Plaintext Ingest &amp; Anchor Lab</h2>
            <p class="cc-muted" style="font-size: 13.5px; margin: 4px 0 0;">
              Hash a local envelope in-browser via Web Crypto SHA-256 and submit only its metadata digest to <code>POST /api/v1/records</code>.
            </p>
          </div>
          {#if !data.apiKey}
            <a href="/api/key" class="cc-btn cc-btn--soft" style="font-size: 12.5px;">Generate API Key →</a>
          {/if}
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin-bottom: 14px;">
          <div>
            <label for="lab-seed" style="display: block; font-size: 12px; font-weight: 700; margin-bottom: 4px;">Local Envelope Seed (hashed in browser)</label>
            <input id="lab-seed" class="cc-input" bind:value={sampleLabel} />
          </div>
          <div>
            <label for="lab-proto" style="display: block; font-size: 12px; font-weight: 700; margin-bottom: 4px;">Protocol</label>
            <select id="lab-proto" class="cc-select" bind:value={protocol}>
              <option value="C7">C7 — Direct E2EE</option>
              <option value="C7G">C7G — Group Ratchet</option>
              <option value="ETH">ETH — EVM Envelope</option>
              <option value="X11">X11 — CDCI Anchor</option>
              <option value="RSE">RSE — Relay Envelope</option>
            </select>
          </div>
          <div>
            <label for="lab-size" style="display: block; font-size: 12px; font-weight: 700; margin-bottom: 4px;">Ciphertext Size (bytes)</label>
            <input id="lab-size" type="number" min="1" max="104857600" class="cc-input" bind:value={payloadSize} />
          </div>
        </div>

        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
          <button type="button" class="btn btn-primary" disabled={labBusy} on:click={submitTestDigest}>
            {labBusy ? 'Submitting…' : 'Submit Zero-Plaintext Digest'}
          </button>
          <button type="button" class="cc-btn cc-btn--soft" disabled={labBusy} on:click={previewAnchor}>
            Compute CS1 OP_RETURN
          </button>
          <button type="button" class="cc-btn cc-btn--soft" style="color: #dc2626;" disabled={labBusy} on:click={testPlaintextBlock}>
            Test Plaintext Rejection (400)
          </button>
        </div>

        {#if labResult}
          <div style={`margin-top: 16px; padding: 14px; border-radius: 12px; border: 1px solid ${labResult.ok ? '#10b981' : '#ef4444'}; background: ${labResult.ok ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)'};`}>
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px;">
              <strong style="font-size: 13.5px;">{labResult.title}</strong>
              {#if labResult.ref}
                <a href={`/tx/${labResult.ref}`} style="font-size: 13px; font-weight: 700; color: #1a73e8;">
                  Inspect TX in Explorer →
                </a>
              {/if}
            </div>
            <pre class="md-pre" style="margin: 0; max-height: 240px; overflow: auto;"><code>{JSON.stringify(labResult.body, null, 2)}</code></pre>
          </div>
        {/if}
      </div>

      <!-- Recent Live Stream Commitments -->
      <div class="dash-panel" style="padding: 0; overflow: hidden;">
        <div style="padding: 14px 18px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center;">
          <strong style="font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b;">
            Recent Indexed Commitments ({recentRecords.length})
          </strong>
          <a href="/explorer" style="font-size: 13px; font-weight: 700; color: #1a73e8;">Open Full Explorer →</a>
        </div>
        {#each recentRecords.slice(0, 6) as rec}
          <a href={`/tx/${rec.ref}`} class="explorer-row">
            <div>
              <div style="font-family: var(--font-mono); font-size: 13px; font-weight: 600; color: #642eff;">
                {rec.hash.slice(0, 16)}…/{rec.id} ↗
              </div>
              <div class="cc-muted" style="font-size: 12px;">{rec.size} bytes · {rec.protocol}</div>
            </div>
            <div>
              <div style="font-size: 13px; font-weight: 600;">{rec.protocolLabel || rec.protocol}</div>
              <div class="cc-muted" style="font-size: 12px;">{rec.blockHeight != null ? `Block #${rec.blockHeight}` : 'Pending'}</div>
            </div>
            <div>
              <span class={`status-pill status-${rec.status}`}>{rec.status}</span>
            </div>
          </a>
        {/each}
      </div>
    {/if}
  </div>
</div>
