<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import type { PageData } from './$types';
  import { connectWalletConnect } from '$lib/walletAuth';

  export let data: PageData;

  let apiKey = data.apiKey;
  let logs = data.logs;
  let busy = false;
  let walletBusy = false;
  let toast = '';
  let testOutput = '';

  $: if (data.apiKey && !apiKey) apiKey = data.apiKey;
  $: if (data.logs && logs.length === 0 && data.logs.length > 0) logs = data.logs;

  async function handleConnect() {
    if (walletBusy) return;
    walletBusy = true;
    try {
      const addr = await connectWalletConnect();
      if (addr) await invalidateAll();
    } catch {
      // ignore cancellation
    } finally {
      walletBusy = false;
    }
  }

  let showIpModal = false;
  let ipInput = '';
  let showScopeModal = false;
  let scopeState: Record<string, boolean> = {};
  let snippetTab: 'curl' | 'sdk' | 'flutter' = 'curl';

  $: originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://crypterchat.ae';
  $: curlSnippet = `curl -X POST ${originUrl}/api/v1/records \\
  -H "Authorization: Bearer ${apiKey?.key || 'eh_live_public_...'}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "ciphertextHash": "<64-hex-sha256-of-ciphertext>",
    "size": 2048,
    "protocol": "C7",
    "channelHash": "<64-hex-channel-digest>",
    "appVersion": "2.0.14"
  }'`;

  $: sdkSnippet = `import { ChatScanClient } from '@crypterchat/chatscan-sdk';

const client = new ChatScanClient({
  baseUrl: '${originUrl}',
  apiKey: '${apiKey?.key || 'eh_live_public_...'}'
});

// Submit zero-plaintext metadata after local X25519 + AES-GCM encryption
const indexed = await client.submitRecord({
  ciphertextHash,
  size: ciphertextBytes.byteLength,
  protocol: 'C7',
  channelHash
});`;

  $: flutterSnippet = `// Drop into crypterchat/mainapp right after X25519 + AES encryption
final response = await http.post(
  Uri.parse('${originUrl}/api/v1/records'),
  headers: {
    'Authorization': 'Bearer ${apiKey?.key || 'eh_live_public_...'}',
    'Content-Type': 'application/json',
  },
  body: jsonEncode({
    'ciphertextHash': sha256.convert(encryptedBytes).toString(),
    'size': encryptedBytes.length,
    'protocol': isGroup ? 'C7G' : 'C7',
    'channelHash': sha256.convert(utf8.encode(chatRoomId)).toString(),
    'appVersion': '2.0.14',
  }),
);`;

  const availableScopes = [
    { id: 'read_users', label: 'Read Users' },
    { id: 'write_users', label: 'Write Users' },
    { id: 'relay_messages', label: 'Relay Encrypted Messages' },
    { id: 'admin', label: 'Server Admin Access' }
  ];

  function flash(msg: string) {
    toast = msg;
    setTimeout(() => {
      if (toast === msg) toast = '';
    }, 3000);
  }

  function copy(text: string, label: string) {
    navigator.clipboard?.writeText(text);
    flash(`${label} copied to clipboard.`);
  }

  async function generateKey(regen = false) {
    busy = true;
    try {
      const res = await fetch('/api/crypterchat/keys', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      const body = await res.json();
      if (res.ok) {
        apiKey = body.key;
        flash(regen ? 'API key regenerated.' : 'Server API key generated.');
      } else {
        flash(body.error || 'Failed to generate key.');
      }
    } finally {
      busy = false;
    }
  }

  async function revokeKey() {
    busy = true;
    try {
      const res = await fetch('/api/crypterchat/keys', { method: 'DELETE' });
      if (res.ok) {
        apiKey = null;
        flash('API key revoked.');
      }
    } finally {
      busy = false;
    }
  }

  async function toggleStatus() {
    if (!apiKey) return;
    const nextStatus = apiKey.status === 'active' ? 'inactive' : 'active';
    const res = await fetch('/api/crypterchat/keys', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: nextStatus })
    });
    if (res.ok) {
      const body = await res.json();
      apiKey = body.key;
      flash(`Key set to ${nextStatus}.`);
    }
  }

  function openIps() {
    ipInput = (apiKey?.allowedIps || []).join(', ');
    showIpModal = true;
  }

  async function saveIps() {
    const allowedIps = ipInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch('/api/crypterchat/keys', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ allowedIps })
    });
    if (res.ok) {
      apiKey = (await res.json()).key;
      showIpModal = false;
      flash('Allowed IP addresses saved.');
    }
  }

  function openScopes() {
    const map: Record<string, boolean> = {};
    for (const s of availableScopes) {
      map[s.id] = Boolean(apiKey?.accessScopes?.includes(s.id));
    }
    scopeState = map;
    showScopeModal = true;
  }

  async function saveScopes() {
    const accessScopes = Object.keys(scopeState).filter((k) => scopeState[k]);
    const res = await fetch('/api/crypterchat/keys', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accessScopes })
    });
    if (res.ok) {
      apiKey = (await res.json()).key;
      showScopeModal = false;
      flash('Access scopes updated.');
    }
  }

  async function testProtectedApi() {
    if (!apiKey) return;
    const res = await fetch('/api/protected', {
      headers: { Authorization: `Bearer ${apiKey.key}` }
    });
    const body = await res.json();
    testOutput = `HTTP ${res.status}: ${body.message || body.error}`;
    const logsRes = await fetch('/api/crypterchat/logs');
    if (logsRes.ok) logs = (await logsRes.json()).logs;
  }

  function exportCsv() {
    const rows = [
      ['Timestamp', 'Method', 'Endpoint', 'Status', 'LatencyMs', 'IP'],
      ...logs.map((l) => [l.createdAt, l.method, l.endpoint, String(l.statusCode), String(l.responseTimeMs), l.ip])
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'crypterchat-api-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

<svelte:head>
  <title>Server Hub &amp; API Keys | CrypterChat</title>
</svelte:head>

<div class="dash-page-root">
  {#if toast}
    <div style="position: fixed; top: 82px; right: 20px; z-index: 300; background: #0f172a; color: #fff; padding: 10px 16px; border-radius: 10px; font-size: 13.5px; box-shadow: 0 12px 24px rgba(0,0,0,0.25);">
      {toast}
    </div>
  {/if}

  <div class="dash-banner">
    <div class="dash-banner-inner">
      <div class="dash-banner-lbl">CrypterChat Server Hub</div>
      <h1>Your Server API Keys</h1>
      {#if data.user && apiKey}
        <div style="display: grid; gap: 8px; max-width: 680px; margin-top: 12px;">
          <div>
            <div style="font-size: 10.5px; text-transform: uppercase; opacity: 0.78;">Public Key</div>
            <div class="dash-key-pill">{apiKey.key}</div>
          </div>
          <div>
            <div style="font-size: 10.5px; text-transform: uppercase; opacity: 0.78;">Secret Key</div>
            <div class="dash-key-pill">{apiKey.secretKey}</div>
          </div>
        </div>
      {:else}
        <p>Provision public and secret API keys, IP allowlists, and scopes for your private CrypterChat server.</p>
      {/if}
    </div>
  </div>

  <div class="dash-subnav">
    <div class="dash-subnav-inner">
      <a href="/api/key" class="dash-tab active">API Keys</a>
      <a href="/server" class="dash-tab">Own Server Setup</a>
      <a href="/chatscan" class="dash-tab">ChatScan Telemetry</a>
      <a href="/docs" class="dash-tab">Server Guide</a>
    </div>
  </div>

  <div class="dash-content">
    {#if !data.user}
      <div class="dash-panel" style="text-align: center; padding: 48px 24px;">
        <h2 style="font-size: 20px; font-weight: 800; margin-bottom: 8px;">Connect with WalletConnect</h2>
        <p class="cc-muted" style="max-width: 44ch; margin: 0 auto 20px;">
          Connect your Web3 wallet via WalletConnect to generate and manage your CrypterChat Server Hub API keys.
        </p>
        <button type="button" class="btn btn-primary" disabled={walletBusy} on:click={handleConnect}>
          {walletBusy ? 'Opening WalletConnect…' : 'Connect Wallet'}
        </button>
      </div>
    {:else if !apiKey}
      <div class="dash-panel" style="display: flex; justify-content: space-between; align-items: center; gap: 18px; flex-wrap: wrap;">
        <div>
          <h2 style="font-size: 18px; font-weight: 700; margin-bottom: 4px;">Generate your server API key</h2>
          <p class="cc-muted" style="font-size: 14px; margin: 0;">
            Provision a public and secret key pair to authenticate your private CrypterChat relay node.
          </p>
        </div>
        <button type="button" class="btn btn-primary" disabled={busy} on:click={() => generateKey(false)}>
          {busy ? 'Generating…' : 'Generate Key'}
        </button>
      </div>
    {:else}
      <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 18px;">
        <button type="button" class="btn btn-primary" on:click={() => copy(apiKey!.key, 'Public Key')}>Copy Public Key</button>
        <button type="button" class="btn btn-outline" on:click={() => copy(apiKey!.secretKey, 'Secret Key')}>Copy Secret Key</button>
        <button type="button" class="cc-btn cc-btn--soft" disabled={busy} on:click={() => generateKey(true)}>Regenerate</button>
        <button type="button" class="cc-btn cc-btn--soft" on:click={testProtectedApi}>Test /api/protected</button>
        <button type="button" class="cc-btn cc-btn--soft" style="color: #dc2626;" disabled={busy} on:click={revokeKey}>Revoke</button>
      </div>

      {#if testOutput}
        <div class="dash-panel" style="font-family: var(--font-mono); font-size: 13px; border-left: 4px solid #1a73e8;">
          {testOutput}
        </div>
      {/if}

      <div class="dash-sec-title">CrypterChat Server Settings</div>
      <div class="dash-panel" style="display: grid; gap: 16px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
          <div>
            <strong>Key Status</strong>
            <div class="cc-muted" style="font-size: 13px;">
              {apiKey.status === 'active' ? 'Currently active and accepting Bearer requests.' : 'Inactive — all API requests will be blocked.'}
            </div>
          </div>
          <button type="button" class={`status-pill status-${apiKey.status}`} style="border: none; padding: 7px 14px;" on:click={toggleStatus}>
            {apiKey.status} · Click to toggle
          </button>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding-top: 14px; border-top: 1px solid var(--line);">
          <div>
            <strong>Allowed IP Addresses</strong>
            <div class="cc-muted" style="font-size: 13px;">
              {apiKey.allowedIps.length > 0 ? apiKey.allowedIps.join(', ') : 'All IP addresses allowed'}
            </div>
          </div>
          <button type="button" class="cc-btn cc-btn--soft" on:click={openIps}>Configure</button>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding-top: 14px; border-top: 1px solid var(--line);">
          <div>
            <strong>Access Scopes</strong>
            <div class="cc-muted" style="font-size: 13px;">
              {apiKey.accessScopes.length > 0 ? apiKey.accessScopes.join(', ') : 'No scopes selected'}
            </div>
          </div>
          <button type="button" class="cc-btn cc-btn--soft" on:click={openScopes}>Edit Scopes</button>
        </div>
      </div>

      <div class="dash-sec-title" style="margin-top: 26px;">ChatScan Ingest Snippets (Zero-Plaintext)</div>
      <div class="dash-panel">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px;">
          <div style="display: flex; gap: 6px;">
            {#each [['curl', 'cURL'], ['sdk', 'ChatScan SDK'], ['flutter', 'Flutter (mainapp)']] as [id, label]}
              <button
                type="button"
                style={`padding: 6px 12px; border-radius: 8px; border: none; font-size: 12.5px; font-weight: 700; background: ${snippetTab === id ? '#1a73e8' : 'rgba(148,163,184,0.16)'}; color: ${snippetTab === id ? '#ffffff' : 'inherit'};`}
                on:click={() => (snippetTab = id as 'curl' | 'sdk' | 'flutter')}
              >
                {label}
              </button>
            {/each}
          </div>
          <button
            type="button"
            class="cc-btn cc-btn--soft"
            style="padding: 5px 12px; font-size: 12px;"
            on:click={() =>
              copy(
                snippetTab === 'curl' ? curlSnippet : snippetTab === 'sdk' ? sdkSnippet : flutterSnippet,
                'Snippet'
              )}
          >
            Copy Snippet
          </button>
        </div>
        <pre class="md-pre" style="margin: 0; overflow-x: auto;"><code>{snippetTab === 'curl' ? curlSnippet : snippetTab === 'sdk' ? sdkSnippet : flutterSnippet}</code></pre>
      </div>

      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 26px; margin-bottom: 12px;">
        <div class="dash-sec-title" style="margin: 0;">Recent Request Logs ({logs.length})</div>
        {#if logs.length > 0}
          <button type="button" class="cc-btn cc-btn--soft" style="padding: 6px 14px; font-size: 12.5px;" on:click={exportCsv}>
            Export CSV
          </button>
        {/if}
      </div>

      <div class="dash-panel" style="padding: 0; overflow-x: auto;">
        <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
          <thead>
            <tr style="border-bottom: 1px solid var(--line); text-align: left;">
              <th style="padding: 12px 16px;">Time</th>
              <th style="padding: 12px 16px;">Endpoint</th>
              <th style="padding: 12px 16px;">Status</th>
              <th style="padding: 12px 16px;">Latency</th>
              <th style="padding: 12px 16px;">IP</th>
            </tr>
          </thead>
          <tbody>
            {#each logs as log}
              <tr style="border-bottom: 1px solid var(--line);">
                <td style="padding: 10px 16px;" class="cc-muted">{new Date(log.createdAt).toLocaleString()}</td>
                <td style="padding: 10px 16px; font-family: var(--font-mono);">{log.method} {log.endpoint}</td>
                <td style="padding: 10px 16px;"><span class={`status-pill ${log.statusCode < 300 ? 'status-active' : 'status-rejected'}`}>{log.statusCode}</span></td>
                <td style="padding: 10px 16px; font-family: var(--font-mono);">{log.responseTimeMs}ms</td>
                <td style="padding: 10px 16px; font-family: var(--font-mono);">{log.ip}</td>
              </tr>
            {:else}
              <tr><td colspan="5" style="padding: 24px; text-align: center;" class="cc-muted">No API requests logged yet. Click "Test /api/protected" above.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>

{#if showIpModal}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="search-modal-backdrop" on:click={() => (showIpModal = false)}>
    <div class="dash-panel" style="width: 100%; max-width: 440px; margin: 0;" on:click|stopPropagation>
      <h3 style="font-size: 17px; font-weight: 700; margin-bottom: 8px;">Allowed IP Addresses</h3>
      <p class="cc-muted" style="font-size: 13px; margin-bottom: 12px;">Comma-separated IPs permitted to use this key. Leave empty to allow all.</p>
      <textarea class="cc-textarea" rows="3" placeholder="192.168.1.1, 10.0.0.1" bind:value={ipInput}></textarea>
      <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px;">
        <button type="button" class="cc-btn cc-btn--soft" on:click={() => (showIpModal = false)}>Cancel</button>
        <button type="button" class="btn btn-primary" on:click={saveIps}>Save IPs</button>
      </div>
    </div>
  </div>
{/if}

{#if showScopeModal}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="search-modal-backdrop" on:click={() => (showScopeModal = false)}>
    <div class="dash-panel" style="width: 100%; max-width: 440px; margin: 0;" on:click|stopPropagation>
      <h3 style="font-size: 17px; font-weight: 700; margin-bottom: 8px;">Access Scopes</h3>
      <div style="display: grid; gap: 10px; margin: 14px 0;">
        {#each availableScopes as s}
          <label style="display: flex; align-items: center; gap: 10px; font-size: 14px; cursor: pointer;">
            <input type="checkbox" bind:checked={scopeState[s.id]} />
            <span>{s.label}</span>
          </label>
        {/each}
      </div>
      <div style="display: flex; justify-content: flex-end; gap: 8px;">
        <button type="button" class="cc-btn cc-btn--soft" on:click={() => (showScopeModal = false)}>Cancel</button>
        <button type="button" class="btn btn-primary" on:click={saveScopes}>Save Scopes</button>
      </div>
    </div>
  </div>
{/if}
