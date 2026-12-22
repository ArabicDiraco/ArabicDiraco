<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import type { PageData } from './$types';
  import type { ActivityItem, Balance, ChainId } from '$lib/wallet-core/src/index.js';
  import { WalletController } from '$lib/wallet/client';
  import { assetKey, chainLabel, earnChains, swapChains, type NetworkMode } from '$lib/wallet/networks';
  import { fromUnits } from '$lib/wallet/payment';
  import WalletSetup from '$lib/components/wallet/WalletSetup.svelte';
  import WalletUnlock from '$lib/components/wallet/WalletUnlock.svelte';
  import WalletSend from '$lib/components/wallet/WalletSend.svelte';
  import WalletSwap from '$lib/components/wallet/WalletSwap.svelte';
  import WalletEarn from '$lib/components/wallet/WalletEarn.svelte';
  import WalletReceive from '$lib/components/wallet/WalletReceive.svelte';
  import WalletActivity from '$lib/components/wallet/WalletActivity.svelte';
  import WalletTokens from '$lib/components/wallet/WalletTokens.svelte';
  import WalletSettings from '$lib/components/wallet/WalletSettings.svelte';
  import '$lib/components/wallet/wallet.css';

  /**
   * Self-custodial multi-chain wallet. Runs entirely in the browser: the recovery phrase and keys are
   * made here, sealed with the user's passphrase in IndexedDB and used only inside the WDK worker.
   * Balances and history are read live from the chains. Nothing is sent to the Diraco backend.
   */
  export let data: PageData;
  const MODE_KEY = 'diraco-wallet-mode';
  const MODE_LABEL: Record<NetworkMode, string> = { testnet: 'Test networks', local: 'Local test chains', mainnet: 'Mainnet' };

  let mode: NetworkMode = data.wallet.modes[0] ?? 'testnet';
  let ctl: WalletController | null = null;
  let phase: 'loading' | 'setup' | 'locked' | 'open' | 'adding' | 'off' = 'loading';
  type View = 'home' | 'send' | 'receive' | 'swap' | 'earn' | 'activity' | 'tokens' | 'settings';
  let view: View = 'home';
  let sendKey: string | null = null;
  let balances: readonly Balance[] = [];
  let activity: readonly ActivityItem[] | null = null;
  let activityError = '';
  let addresses: Partial<Record<ChainId, string>> = {};
  let walletName = '';
  let accountName = '';
  let loadError = '';
  let refreshing = false;

  async function open(m: NetworkMode) {
    phase = 'loading';
    await ctl?.lock().catch(() => {});
    ctl?.storage.close();
    ctl = null;
    if (!data.wallet.modes.includes(m)) return (phase = 'off');
    mode = m;
    localStorage.setItem(MODE_KEY, m);
    try {
      ctl = await WalletController.open(m, data.wallet, data.walletUser);
      phase = (await ctl.hasWallet()) ? 'locked' : 'setup';
      walletName = ctl.walletName(await ctl.activeWallet());
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'The wallet could not start in this browser.';
      phase = 'off';
    }
  }

  async function opened() {
    if (!ctl) return;
    phase = 'open';
    view = 'home';
    await refresh();
  }

  async function refresh() {
    if (!ctl || phase !== 'open') return;
    refreshing = true;
    const w = await ctl.activeWallet();
    const a = await ctl.activeAccount();
    walletName = ctl.walletName(w);
    accountName = ctl.accountName(w, a);
    try {
      addresses = await ctl.addresses();
      balances = await ctl.balances();
    } catch (e) {
      if (e instanceof Error && e.name === 'WalletLockedError') return void (phase = 'locked');
    }
    try {
      activityError = '';
      activity = await ctl.activity();
    } catch {
      activityError = 'History could not be read right now.';
      activity = activity ?? [];
    }
    refreshing = false;
  }

  async function lock() {
    await ctl?.lock();
    balances = [];
    activity = null;
    addresses = {};
    phase = 'locked';
  }

  /* auto-lock after inactivity */
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  function bump() {
    clearTimeout(idleTimer);
    if (phase === 'open' && ctl) idleTimer = setTimeout(lock, ctl.prefs.autoLockMinutes * 60_000);
  }
  $: if (phase === 'open') bump();
  let poll: ReturnType<typeof setInterval> | undefined;

  onMount(() => {
    const saved = localStorage.getItem(MODE_KEY) as NetworkMode | null;
    void open(saved && data.wallet.modes.includes(saved) ? saved : mode);
    poll = setInterval(() => phase === 'open' && view === 'home' && !refreshing && refresh(), 30_000);
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, bump);
  });
  onDestroy(() => {
    clearTimeout(idleTimer);
    clearInterval(poll);
    if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'keydown']) removeEventListener(ev, bump);
    void ctl?.lock();
  });

  async function switchWallet(w: number) {
    await ctl!.switchWallet(w);
    walletName = ctl!.walletName(w);
    phase = 'locked';
  }
  async function addWallet() {
    await ctl!.addWallet();
    phase = 'adding';
  }
  async function cancelAdd() {
    // the empty slot was never filled: go back to the first wallet
    await ctl!.switchWallet(0).catch(() => {});
    phase = 'locked';
  }
  async function resetDevice() {
    await ctl!.resetDevice();
    await open(mode);
  }

  let tabs: [View, string][];
  $: canSwap = !!ctl && swapChains(ctl.net).length > 0;
  $: canEarn = !!ctl && earnChains(ctl.net).length > 0;
  $: tabs = [['home', 'Portfolio'], ['send', 'Send'], ['receive', 'Receive'], ...(canSwap ? [['swap', 'Swap'] as [View, string]] : []), ...(canEarn ? [['earn', 'Earn'] as [View, string]] : []), ['activity', 'History'], ['tokens', 'Tokens'], ['settings', 'Settings']];
  $: visible = balances.filter((b) => b.unavailable || b.amount > 0n || !b.asset.token);
  $: chainsDown = [...new Set(balances.filter((b) => b.unavailable).map((b) => chainLabel(b.asset.chain)))];
</script>

<svelte:head>
  <title>Wallet — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head">
    <div>
      <h1>Wallet</h1>
      <p>Your own crypto wallet. The keys stay in this browser; Diraco never holds them.</p>
    </div>
    {#if phase === 'open'}
      <div class="bk-actions">
        <span class="wl-pill">{walletName} · {accountName}</span>
        <button type="button" class="btn btn--secondary btn--sm" on:click={lock}>Lock</button>
      </div>
    {/if}
  </header>

  <div class="wl-actions" style="justify-content:space-between">
    <div class="bk-seg" role="tablist" aria-label="Network">
      {#each data.wallet.modes as m}
        <button type="button" role="tab" class:on={m === mode} aria-selected={m === mode} on:click={() => m !== mode && open(m)}>{MODE_LABEL[m]}</button>
      {/each}
    </div>
    {#if !data.wallet.modes.includes('mainnet')}
      <span class="wl-pill" title="Real-money networks stay off until the wallet has passed an independent security review and the regulatory work is done.">Mainnet: locked</span>
    {:else}
      <span class="wl-pill real">Mainnet uses real money</span>
    {/if}
  </div>

  {#if ctl && !ctl.net.realMoney}
    <p class="bk-sandbox" role="note">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></svg>
      <span><b>{ctl.net.label}.</b> Real transactions on {mode === 'local' ? 'local developer chains' : 'public test networks'}; the coins have no value. Never send real crypto to these addresses.</span>
    </p>
  {/if}

  {#if phase === 'loading'}
    <p class="bk-empty">Starting the wallet…</p>
  {:else if phase === 'off'}
    <section class="bk-panel"><p class="wl-muted">{loadError || 'No wallet networks are turned on for this site.'}</p></section>
  {:else if ctl && (phase === 'setup' || phase === 'adding')}
    <WalletSetup {ctl} first={phase === 'setup'} on:done={opened} on:cancel={cancelAdd} />
  {:else if ctl && phase === 'locked'}
    <WalletUnlock {ctl} {walletName} on:done={opened} />
  {:else if ctl}
    <nav class="bk-seg" aria-label="Wallet">
      {#each tabs as [v, label]}
        <button type="button" class:on={view === v} aria-current={view === v ? 'page' : undefined} on:click={() => ((view = v), v === 'home' && refresh())}>{label}</button>
      {/each}
    </nav>

    {#if view === 'home'}
      <section class="bk-grid2">
        <div class="bk-panel">
          <div class="wl-actions" style="justify-content:space-between;margin-bottom:.5rem">
            <h2 style="margin:0">Portfolio</h2>
            <button type="button" class="wl-link" on:click={refresh} disabled={refreshing}>{refreshing ? 'Updating…' : 'Refresh'}</button>
          </div>
          <p class="wl-muted">Live balances read from each chain for {accountName}.</p>
          {#if chainsDown.length}<p class="alert alert--error" role="alert">Could not reach {chainsDown.join(', ')} right now; those balances are not shown.</p>{/if}
          <ul class="bk-list" data-testid="wallet-balances">
            {#each visible as b (assetKey(b.asset))}
              <li class="bk-row">
                <span class="bk-coin bk-coin--crypto" class:bk-coin--long={b.asset.symbol.length > 3} aria-hidden="true">{b.asset.symbol.slice(0, 4)}</span>
                <span class="bk-what"><b>{b.asset.symbol}</b><em>{b.asset.token ? `${b.asset.name ?? b.asset.symbol} · ` : ''}{chainLabel(b.asset.chain)}</em></span>
                <span class="bk-amt">
                  {#if b.unavailable}<span class="wl-muted">unavailable</span>{:else}{fromUnits(b.amount, b.asset.decimals, 8)}{/if}
                  <br /><button type="button" class="wl-link" style="font-size:.8125rem" on:click={() => ((sendKey = assetKey(b.asset)), (view = 'send'))}>Send</button>
                </span>
              </li>
            {/each}
          </ul>
          {#if balances.length > visible.length}<p class="wl-muted" style="margin-top:.75rem">{balances.length - visible.length} token{balances.length - visible.length === 1 ? '' : 's'} with a zero balance not shown.</p>{/if}
        </div>
        <div class="bk-panel">
          <div class="wl-actions" style="justify-content:space-between;margin-bottom:.5rem">
            <h2 style="margin:0">Recent activity</h2>
            <button type="button" class="wl-link" on:click={() => (view = 'activity')}>All</button>
          </div>
          <WalletActivity {ctl} items={activity} error={activityError} limit={6} />
          <div class="wl-actions" style="margin-top:1rem">
            <button type="button" class="btn btn--sm" on:click={() => ((sendKey = null), (view = 'send'))}>Send</button>
            <button type="button" class="btn btn--secondary btn--sm" on:click={() => (view = 'receive')}>Receive</button>
            {#if canSwap}<button type="button" class="btn btn--secondary btn--sm" on:click={() => (view = 'swap')}>Swap</button>{/if}
          </div>
        </div>
      </section>
    {:else if view === 'send'}
      <WalletSend {ctl} {balances} initial={sendKey} on:sent={refresh} />
    {:else if view === 'swap'}
      <WalletSwap {ctl} {balances} on:sent={refresh} />
    {:else if view === 'earn'}
      <WalletEarn {ctl} {balances} on:sent={refresh} />
    {:else if view === 'receive'}
      <WalletReceive {ctl} {addresses} />
    {:else if view === 'activity'}
      <section class="bk-panel">
        <div class="wl-actions" style="justify-content:space-between;margin-bottom:.5rem">
          <h2 style="margin:0">History</h2>
          <button type="button" class="wl-link" on:click={refresh}>{refreshing ? 'Updating…' : 'Refresh'}</button>
        </div>
        <WalletActivity {ctl} items={activity} error={activityError} />
      </section>
    {:else if view === 'tokens'}
      <WalletTokens {ctl} on:changed={refresh} />
    {:else}
      <WalletSettings {ctl} on:wallet={(e) => switchWallet(e.detail)} on:addWallet={addWallet} on:account={refresh} on:changed={refresh} on:reset={resetDevice} />
    {/if}
  {/if}
</div>
