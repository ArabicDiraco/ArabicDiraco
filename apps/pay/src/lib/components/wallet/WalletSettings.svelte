<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import type { ChainId } from '$lib/wallet-core/src/index.js';
  import type { WalletController } from '$lib/wallet/client';
  import { chainLabel } from '$lib/wallet/networks';

  /** Wallets, accounts and their addresses, backup, auto-lock and removing the wallet from this device. */
  export let ctl: WalletController;
  const dispatch = createEventDispatcher<{ wallet: number; addWallet: void; account: number; changed: void; reset: void }>();

  let walletCount = 1;
  let activeWallet = 0;
  let activeAccount = 0;
  let addrs: Partial<Record<ChainId, string>>[] = [];
  let renaming = '';
  let newName = '';

  async function load() {
    walletCount = await ctl.walletCount();
    activeWallet = await ctl.activeWallet();
    activeAccount = await ctl.activeAccount();
    const n = Math.max(ctl.accountCount(activeWallet), activeAccount + 1);
    addrs = [];
    for (let a = 0; a < n; a++) addrs = [...addrs, await ctl.addresses(a)];
  }
  onMount(load);

  async function rename(kind: 'wallet' | 'account', idx: number) {
    const name = newName.trim().slice(0, 40);
    if (!name) return (renaming = '');
    if (kind === 'wallet') await ctl.savePrefs({ walletNames: { ...ctl.prefs.walletNames, [idx]: name } });
    else await ctl.savePrefs({ accountNames: { ...ctl.prefs.accountNames, [`${activeWallet}:${idx}`]: name } });
    renaming = '';
    dispatch('changed');
  }
  async function addAccount() {
    const a = await ctl.addAccount();
    await load();
    dispatch('account', a);
  }
  async function useAccount(a: number) {
    await ctl.setAccount(a);
    activeAccount = a;
    dispatch('account', a);
  }

  // backup
  let showPass = '';
  let phrase: string[] = [];
  let backupError = '';
  async function reveal() {
    backupError = '';
    try {
      phrase = (await ctl.exportSeed(showPass)).split(' ');
      showPass = '';
    } catch (e) {
      backupError = e instanceof Error && e.name === 'VaultDecryptError' ? 'That passphrase is not right.' : 'Could not read the recovery phrase.';
    }
  }

  let lockMinutes = ctl.prefs.autoLockMinutes;
  async function saveLock() {
    await ctl.savePrefs({ autoLockMinutes: lockMinutes });
    dispatch('changed');
  }

  let confirmReset = '';
  const asChain = (c: string) => c as ChainId;
</script>

<div class="wl-stack">
  <section class="bk-panel">
    <h2>Wallets</h2>
    <p class="wl-muted">Each wallet has its own recovery phrase. Switching wallets asks for that wallet’s passphrase.</p>
    <ul class="bk-list">
      {#each Array.from({ length: walletCount }, (_, i) => i) as w}
        <li class="bk-row">
          <span class="bk-icon" aria-hidden="true">{w + 1}</span>
          <span class="bk-what">
            {#if renaming === `w${w}`}
              <form on:submit|preventDefault={() => rename('wallet', w)} class="wl-actions"><input class="input" bind:value={newName} maxlength="40" aria-label="Wallet name" /><button class="btn btn--sm">Save</button></form>
            {:else}
              <b>{ctl.walletName(w)}</b><em>{w === activeWallet ? 'In use' : 'Locked'}</em>
            {/if}
          </span>
          <span class="wl-actions">
            <button type="button" class="wl-link" on:click={() => ((renaming = `w${w}`), (newName = ctl.walletName(w)))}>Rename</button>
            {#if w !== activeWallet}<button type="button" class="btn btn--secondary btn--sm" on:click={() => dispatch('wallet', w)}>Switch</button>{/if}
          </span>
        </li>
      {/each}
    </ul>
    <button type="button" class="btn btn--secondary btn--sm" style="margin-top:1rem" on:click={() => dispatch('addWallet')}>Add or import a wallet</button>
  </section>

  <section class="bk-panel">
    <h2>Accounts and addresses</h2>
    <p class="wl-muted">Accounts of {ctl.walletName(activeWallet)}. All come from the same recovery phrase, each with its own addresses.</p>
    {#each addrs as a, i}
      <div class="wl-stack" style="padding:1rem 0;border-bottom:1px solid var(--ad-line)">
        <div class="wl-actions" style="justify-content:space-between">
          {#if renaming === `a${i}`}
            <form on:submit|preventDefault={() => rename('account', i)} class="wl-actions"><input class="input" bind:value={newName} maxlength="40" aria-label="Account name" /><button class="btn btn--sm">Save</button></form>
          {:else}
            <b>{ctl.accountName(activeWallet, i)} {#if i === activeAccount}<span class="bk-status completed">In use</span>{/if}</b>
          {/if}
          <span class="wl-actions">
            <button type="button" class="wl-link" on:click={() => ((renaming = `a${i}`), (newName = ctl.accountName(activeWallet, i)))}>Rename</button>
            {#if i !== activeAccount}<button type="button" class="btn btn--secondary btn--sm" on:click={() => useAccount(i)}>Use</button>{/if}
          </span>
        </div>
        <dl class="bk-kv">
          {#each Object.entries(a) as [chain, address]}<dt>{chainLabel(asChain(chain))}</dt><dd class="wl-mono">{address}</dd>{/each}
        </dl>
      </div>
    {/each}
    <button type="button" class="btn btn--secondary btn--sm" style="margin-top:1rem" on:click={addAccount}>Add account</button>
  </section>

  <section class="bk-grid2">
    <div class="bk-panel wl-stack">
      <h2>Back up</h2>
      {#if phrase.length}
        <p class="wl-muted">Write these words down, in order, and keep them offline. Never type them into a website or share them.</p>
        <ol class="wl-words">{#each phrase as w}<li>{w}</li>{/each}</ol>
        <button type="button" class="btn btn--secondary btn--sm" on:click={() => (phrase = [])}>Hide words</button>
      {:else}
        <p class="wl-muted">Show the recovery phrase of {ctl.walletName(activeWallet)}. Make sure nobody can see your screen.</p>
        <form class="wl-stack" on:submit|preventDefault={reveal}>
          <div class="field"><label for="bk-pass">Wallet passphrase</label><input id="bk-pass" class="input" type="password" bind:value={showPass} autocomplete="current-password" required /></div>
          {#if backupError}<p class="alert alert--error" role="alert">{backupError}</p>{/if}
          <button class="btn btn--secondary btn--sm">Show recovery phrase</button>
        </form>
      {/if}
    </div>
    <div class="bk-panel wl-stack">
      <h2>Security</h2>
      <div class="field">
        <label for="lock-min">Lock automatically after</label>
        <select id="lock-min" class="input" bind:value={lockMinutes} on:change={saveLock}>
          {#each [1, 5, 10, 30, 60] as m}<option value={m}>{m} minute{m === 1 ? '' : 's'} without activity</option>{/each}
        </select>
      </div>
      <p class="wl-muted">Network: {ctl.net.label}. Keys are encrypted in this browser with your passphrase (AES-GCM, PBKDF2 600,000 rounds) and used only inside a separate worker.</p>
      <h2 style="margin-top:1rem">Remove from this device</h2>
      <p class="wl-muted">Deletes every wallet of “{ctl.net.label}” from this browser. Only your recovery phrases can bring them back. Type REMOVE to confirm.</p>
      <div class="wl-actions" style="flex-wrap:nowrap">
        <input class="input" bind:value={confirmReset} aria-label="Type REMOVE to confirm" style="flex:1;min-width:0" />
        <button type="button" class="btn btn--secondary btn--sm wl-danger" disabled={confirmReset !== 'REMOVE'} on:click={() => dispatch('reset')}>Remove</button>
      </div>
    </div>
  </section>
</div>
