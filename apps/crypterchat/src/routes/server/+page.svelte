<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import type { PageData } from './$types';
  import { connectWalletConnect } from '$lib/walletAuth';

  export let data: PageData;

  let walletBusy = false;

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

  let name = data.server?.name || 'My Private CrypterChat Server';
  let restApiUrl = data.server?.restApiUrl || 'https://api.yourdomain.com';
  let wsUrl = data.server?.wsUrl || 'wss://ws.yourdomain.com';
  let identityKey =
    data.server?.identityKey || 'ed25519:A8B9C7D6E5F4G3H2I1J0K9L8M7N6O5P4Q3R2S1T0U9V';
  let requireMtls = data.server?.requireMtls ?? true;
  let ephemeralStorage = data.server?.ephemeralStorage ?? true;
  let status = data.server?.status || 'unverified';

  let testing = false;
  let saving = false;
  let notice = '';
  let errMsg = '';

  async function saveConfig() {
    saving = true;
    errMsg = '';
    notice = '';
    try {
      const res = await fetch('/api/crypterchat/servers', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, restApiUrl, wsUrl, requireMtls, ephemeralStorage })
      });
      const body = await res.json();
      if (!res.ok) {
        errMsg = body.error || 'Could not save server configuration.';
        return;
      }
      identityKey = body.server.identityKey;
      status = body.server.status;
      notice = 'Server configuration saved.';
    } finally {
      saving = false;
    }
  }

  async function testConnection() {
    testing = true;
    errMsg = '';
    notice = '';
    try {
      const res = await fetch('/api/crypterchat/servers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, restApiUrl, wsUrl, requireMtls, ephemeralStorage })
      });
      const body = await res.json();
      if (!res.ok) {
        errMsg = body.message || body.error || 'Connection test failed.';
        status = 'offline';
        return;
      }
      status = body.status;
      if (body.server?.identityKey) identityKey = body.server.identityKey;
      notice = body.message;
    } finally {
      testing = false;
    }
  }

  function copyKey() {
    navigator.clipboard?.writeText(identityKey);
    notice = 'Server identity key copied.';
  }
</script>

<svelte:head>
  <title>Own Server Setup | CrypterChat</title>
</svelte:head>

<div class="dash-page-root">
  <div class="dash-banner">
    <div class="dash-banner-inner">
      <div class="dash-banner-lbl">CrypterChat Server Configuration</div>
      <h1>Own Server Setup</h1>
      <p>Configure custom HTTPS REST routes, WSS WebSocket gateways, and zero-knowledge storage policies for your self-hosted backend.</p>
    </div>
  </div>

  <div class="dash-subnav">
    <div class="dash-subnav-inner">
      <a href="/api/key" class="dash-tab">API Keys</a>
      <a href="/server" class="dash-tab active">Own Server Setup</a>
      <a href="/chatscan" class="dash-tab">ChatScan Telemetry</a>
      <a href="/docs" class="dash-tab">Server Guide</a>
    </div>
  </div>

  <div class="dash-content">
    {#if !data.user}
      <div class="dash-panel" style="text-align: center; padding: 48px 24px;">
        <h2 style="font-size: 20px; font-weight: 800; margin-bottom: 8px;">Connect Wallet to configure your server</h2>
        <p class="cc-muted" style="max-width: 46ch; margin: 0 auto 20px;">
          Connect with WalletConnect to save and test your private CrypterChat relay endpoints.
        </p>
        <button type="button" class="btn btn-primary" disabled={walletBusy} on:click={handleConnect}>
          {walletBusy ? 'Opening WalletConnect…' : 'Connect Wallet'}
        </button>
      </div>
    {:else}
      {#if notice}
        <div class="dash-panel" style="border-left: 4px solid #10b981; font-size: 14px;">{notice}</div>
      {/if}
      {#if errMsg}
        <div class="dash-panel" style="border-left: 4px solid #ef4444; color: #dc2626; font-size: 14px;">{errMsg}</div>
      {/if}

      <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 18px; flex-wrap: wrap;">
        <button type="button" class="btn btn-primary" disabled={testing} on:click={testConnection}>
          {testing ? 'Testing…' : 'Test Connection'}
        </button>
        <span class={`status-pill status-${status}`}>{status}</span>
      </div>

      <div class="dash-sec-title">Endpoints Configuration</div>
      <div class="dash-panel" style="display: grid; gap: 14px;">
        <div>
          <label for="srv-name" style="display: block; font-size: 12.5px; font-weight: 700; margin-bottom: 5px;">Node Name</label>
          <input id="srv-name" class="cc-input" bind:value={name} />
        </div>
        <div>
          <label for="srv-rest" style="display: block; font-size: 12.5px; font-weight: 700; margin-bottom: 5px;">REST API URL (HTTPS)</label>
          <input id="srv-rest" class="cc-input" bind:value={restApiUrl} placeholder="https://api.yourdomain.com" />
        </div>
        <div>
          <label for="srv-ws" style="display: block; font-size: 12.5px; font-weight: 700; margin-bottom: 5px;">WebSocket URL (WSS)</label>
          <input id="srv-ws" class="cc-input" bind:value={wsUrl} placeholder="wss://ws.yourdomain.com" />
        </div>
        <div>
          <button type="button" class="btn btn-primary" disabled={saving} on:click={saveConfig}>
            {saving ? 'Saving…' : 'Save Configuration'}
          </button>
        </div>
      </div>

      <div class="dash-sec-title">Security &amp; Credentials</div>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px;">
        <div class="dash-panel" style="margin: 0;">
          <h3 style="font-size: 16px; font-weight: 700; margin-bottom: 6px;">Server Identity Key</h3>
          <p class="cc-muted" style="font-size: 13px; margin-bottom: 12px;">
            Public ed25519 key used by mobile clients to verify your private node.
          </p>
          <div style="display: flex; gap: 8px; align-items: center;">
            <code style="flex: 1; font-family: var(--font-mono); font-size: 12px; background: rgba(148,163,184,0.14); padding: 9px 10px; border-radius: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              {identityKey}
            </code>
            <button type="button" class="cc-btn cc-btn--soft" style="padding: 8px 12px; font-size: 12.5px;" on:click={copyKey}>Copy</button>
          </div>
        </div>

        <div class="dash-panel" style="margin: 0; display: grid; gap: 14px;">
          <h3 style="font-size: 16px; font-weight: 700; margin: 0;">Security Policies</h3>
          <label style="display: flex; justify-content: space-between; align-items: center; gap: 12px; cursor: pointer;">
            <span>
              <strong style="display: block; font-size: 14px;">Require Mutual TLS</strong>
              <span class="cc-muted" style="font-size: 12.5px;">Clients must present a valid cert</span>
            </span>
            <input type="checkbox" bind:checked={requireMtls} />
          </label>
          <label style="display: flex; justify-content: space-between; align-items: center; gap: 12px; cursor: pointer;">
            <span>
              <strong style="display: block; font-size: 14px;">Ephemeral Storage</strong>
              <span class="cc-muted" style="font-size: 12.5px;">Wipe encrypted queues immediately on delivery</span>
            </span>
            <input type="checkbox" bind:checked={ephemeralStorage} />
          </label>
        </div>
      </div>
    {/if}
  </div>
</div>
