<script lang="ts">
  import { onMount } from 'svelte';
  import { goto, invalidateAll } from '$app/navigation';
  import type { PageData } from './$types';
  import { connectWalletConnect } from '$lib/walletAuth';

  export let data: PageData;

  let walletBusy = false;
  let walletError = '';

  async function handleWalletConnect() {
    if (walletBusy) return;
    walletError = '';
    walletBusy = true;
    try {
      const addr = await connectWalletConnect();
      if (addr) {
        await invalidateAll();
        goto(data.next || '/api/key');
      }
    } catch (e: unknown) {
      walletError = e instanceof Error ? e.message : 'Failed to connect WalletConnect.';
    } finally {
      walletBusy = false;
    }
  }

  onMount(() => {
    handleWalletConnect();
  });
</script>

<svelte:head>
  <title>WalletConnect Login | CrypterChat</title>
</svelte:head>

<section class="cc-auth-stage">
  <div class="cc-card cc-login-card">
    <img src="/crypterchat.svg" alt="CrypterChat" class="cc-login-wordmark" />

    <h1>Connect with WalletConnect</h1>
    <p class="cc-muted" style="font-size: 14px; line-height: 1.55;">
      Scan the WalletConnect QR code with your wallet app to sign in to CrypterChat. No passwords or email required.
    </p>

    {#if walletError}
      <div style="width: 100%; background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; padding: 10px 12px; border-radius: 10px; font-size: 13px;">
        {walletError}
      </div>
    {/if}

    <button
      type="button"
      class="btn btn-primary"
      style="width: 100%; padding: 13px 18px; border-radius: 12px; font-size: 15px;"
      disabled={walletBusy}
      on:click={handleWalletConnect}
    >
      {walletBusy ? 'Opening WalletConnect…' : 'Open WalletConnect'}
    </button>

    <div class="cc-login-foot">
      <a href="/docs">Documentation →</a>
      <a href="/">Return Home</a>
    </div>
  </div>
</section>

<style>
  .cc-auth-stage {
    min-height: calc(100dvh - 200px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 4rem 1.25rem;
    background: var(--panel1-bg);
    transition: background-color 0.25s ease;
  }

  :global(html.dark) .cc-auth-stage {
    background: #090f1d;
  }

  .cc-login-card {
    width: 100%;
    max-width: 440px;
    display: grid;
    justify-items: center;
    text-align: center;
    gap: 1rem;
    padding: 2.25rem 2rem;
  }

  .cc-login-wordmark {
    height: 32px;
    width: auto;
  }

  :global(html.dark) .cc-login-wordmark {
    filter: brightness(0) invert(1);
  }

  .cc-login-card h1 {
    font-size: 1.55rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--ink);
  }

  :global(html.dark) .cc-login-card h1 {
    color: #ffffff;
  }

  .cc-login-foot {
    width: 100%;
    margin-top: 0.5rem;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
    display: flex;
    justify-content: space-between;
    font-size: 13.5px;
    font-weight: 600;
    color: #1a73e8;
  }

  :global(html.dark) .cc-login-foot {
    border-top-color: #1e293b;
    color: #60a5fa;
  }
</style>
