<script lang="ts">
  import { goto, invalidateAll } from '$app/navigation';
  import type { PageData } from './$types';
  import { disconnectWallet } from '$lib/walletAuth';

  export let data: PageData;

  async function signOut() {
    await disconnectWallet();
    await fetch('/authentic/logout', { method: 'POST' }).catch(() => {});
    await invalidateAll();
    goto('/');
  }
</script>

<svelte:head>
  <title>Account | CrypterChat</title>
</svelte:head>

<section class="cc-account-stage">
  <div class="cc-container" style="max-width: 760px;">
    <div class="cc-card cc-account-card">
      <div class="cc-account-head">
        <img src="/CRYPTERCHAT_logo.svg" alt="CrypterChat" width="48" height="48" />
        <div>
          <span class="cc-account-badge">
            <span class="wallet-dot-pulse" aria-hidden="true"></span>
            {data.user.walletAddress
              ? `Web3 Wallet (${data.user.authProvider || 'walletconnect'})`
              : 'AUTHENTIC Verified'}
          </span>
          <h1>{data.user.displayName}</h1>
          <p class="cc-muted" style="font-family: var(--font-mono); font-size: 13px; word-break: break-all;">
            {data.user.walletAddress || data.user.email}
          </p>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px;">
        <a href="/api/key" class="community-card" style="padding: 16px;">
          <strong>Server Hub &amp; API Keys</strong>
          <div class="cc-muted" style="font-size: 12.5px; margin-top: 4px;">Manage keys, IPs &amp; scopes</div>
        </a>
        <a href="/server" class="community-card" style="padding: 16px;">
          <strong>Own Server Setup</strong>
          <div class="cc-muted" style="font-size: 12.5px; margin-top: 4px;">Configure REST &amp; WSS nodes</div>
        </a>
        <a href="/chatscan" class="community-card" style="padding: 16px;">
          <strong>ChatScan Telemetry</strong>
          <div class="cc-muted" style="font-size: 12.5px; margin-top: 4px;">Inspect live relay health</div>
        </a>
      </div>

      <div class="cc-account-actions">
        <a href="/explorer" class="btn btn-primary">Open CDCI Explorer</a>
        <a href="/community" class="cc-btn cc-btn--soft">Community</a>
        <button type="button" class="cc-btn cc-btn--soft" style="margin-left: auto;" on:click={signOut}>
          Disconnect / Sign out
        </button>
      </div>
    </div>
  </div>
</section>

<style>
  .cc-account-stage {
    min-height: calc(100dvh - 220px);
    padding: 4rem 0;
    background: var(--panel1-bg);
  }

  :global(html.dark) .cc-account-stage {
    background: #090f1d;
  }

  .cc-account-card {
    display: grid;
    gap: 1.5rem;
  }

  .cc-account-head {
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .cc-account-head h1 {
    font-size: 1.6rem;
    font-weight: 800;
    color: var(--ink);
    margin: 0.2rem 0 0.15rem;
  }

  :global(html.dark) .cc-account-head h1 {
    color: #ffffff;
  }

  .cc-account-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
    color: #1d4ed8;
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    padding: 3px 10px;
    border-radius: 999px;
  }

  :global(html.dark) .cc-account-badge {
    background: rgba(37, 99, 235, 0.18);
    border-color: rgba(59, 130, 246, 0.35);
    color: #93c5fd;
  }

  .cc-account-actions {
    display: flex;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
  }

  :global(html.dark) .cc-account-actions {
    border-top-color: #1e293b;
  }
</style>
