<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { WalletController } from '$lib/wallet/client';

  /** Unlock with the wallet passphrase. A wrong one fails the vault's authenticated decryption. */
  export let ctl: WalletController;
  export let walletName = '';
  const dispatch = createEventDispatcher<{ done: void }>();
  let pass = '';
  let busy = false;
  let error = '';
  let tries = 0;

  async function unlock() {
    error = '';
    busy = true;
    try {
      await ctl.unlock(pass);
      pass = '';
      dispatch('done');
    } catch (e) {
      tries++;
      const name = e instanceof Error ? e.name : '';
      error = name === 'VaultDecryptError' ? 'That passphrase is not right.' : 'Could not unlock the wallet. Try again.';
      // slow down guessing in this tab
      await new Promise((r) => setTimeout(r, Math.min(8000, 500 * 2 ** tries)));
    } finally {
      busy = false;
    }
  }
</script>

<section class="bk-panel wl-stack" style="max-width:28rem">
  <h2>Unlock {walletName || 'your wallet'}</h2>
  <p class="wl-muted">Enter the passphrase you chose for this wallet on this device.</p>
  <form class="wl-stack" on:submit|preventDefault={unlock}>
    <div class="field">
      <label for="unlock-pass">Wallet passphrase</label>
      <!-- svelte-ignore a11y-autofocus -->
      <input id="unlock-pass" class="input" type="password" bind:value={pass} autocomplete="current-password" required autofocus />
    </div>
    {#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
    <button class="btn" disabled={busy || !pass}>{busy ? 'Unlocking…' : 'Unlock'}</button>
  </form>
</section>
