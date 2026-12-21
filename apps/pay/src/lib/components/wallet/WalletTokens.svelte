<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { Asset, ChainId } from '$lib/wallet-core/src/index.js';
  import type { WalletController } from '$lib/wallet/client';
  import { assetKey, chainLabel } from '$lib/wallet/networks';
  import { lookupToken, TokenLookupError } from '$lib/wallet/tokens';

  /** Token management: hide or show tokens, and add any ERC-20 / SPL / TRC-20 token by its contract. */
  export let ctl: WalletController;
  const dispatch = createEventDispatcher<{ changed: void }>();
  $: shown = ctl.assets();
  $: hidden = ctl.net.assets.filter((a) => ctl.prefs.hiddenTokens.includes(assetKey(a)));
  $: tokenChains = (Object.keys(ctl.net.chains) as ChainId[]).filter((c) => c !== 'bitcoin') as ChainId[];
  let chain: ChainId = 'ethereum';
  $: if (!tokenChains.includes(chain)) chain = tokenChains[0] ?? 'ethereum';
  let contract = '';
  let found: Asset | null = null;
  let busy = false;
  let error = '';

  async function check() {
    error = '';
    found = null;
    busy = true;
    try {
      found = await lookupToken(ctl.net, chain, contract);
    } catch (e) {
      error = e instanceof TokenLookupError ? e.message : 'Could not check that token.';
    } finally {
      busy = false;
    }
  }
  async function add() {
    if (!found) return;
    await ctl.addToken(found);
    found = null;
    contract = '';
    shown = ctl.assets();
    dispatch('changed');
  }
  async function remove(a: Asset) {
    await ctl.removeToken(a);
    shown = ctl.assets();
    dispatch('changed');
  }
  async function restore(a: Asset) {
    await ctl.addToken(a);
    shown = ctl.assets();
    dispatch('changed');
  }
</script>

<section class="bk-grid2">
  <div class="bk-panel">
    <h2>Your tokens</h2>
    <ul class="bk-list">
      {#each shown as a (assetKey(a))}
        <li class="bk-row">
          <span class="bk-coin bk-coin--crypto" class:bk-coin--long={a.symbol.length > 3} aria-hidden="true">{a.symbol.slice(0, 4)}</span>
          <span class="bk-what"><b>{a.symbol} · {chainLabel(a.chain)}</b><em class="wl-mono">{a.token ?? 'Native coin'}</em></span>
          {#if a.token}<button type="button" class="wl-link" on:click={() => remove(a)}>Hide</button>{:else}<span></span>{/if}
        </li>
      {/each}
    </ul>
    {#if hidden.length}
      <p class="wl-muted" style="margin-top:1rem">Hidden: {#each hidden as a, i}<button type="button" class="wl-link" on:click={() => restore(a)}>{a.symbol} on {chainLabel(a.chain)}</button>{i < hidden.length - 1 ? ', ' : ''}{/each}</p>
    {/if}
  </div>
  <div class="bk-panel wl-stack">
    <h2>Add a token</h2>
    <p class="wl-muted">Paste the token’s contract (or Solana mint) address. Diraco checks it on the chain before adding it. Anyone can create a token with any name: only add contracts from a source you trust.</p>
    <form class="wl-stack" on:submit|preventDefault={check}>
      <div class="field">
        <label for="tok-chain">Network</label>
        <select id="tok-chain" class="input" bind:value={chain} on:change={() => (found = null)}>
          {#each tokenChains as c}<option value={c}>{chainLabel(c)}</option>{/each}
        </select>
      </div>
      <div class="field">
        <label for="tok-addr">Contract address</label>
        <input id="tok-addr" class="input wl-mono" bind:value={contract} autocomplete="off" spellcheck="false" required on:input={() => (found = null)} />
      </div>
      {#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
      {#if found}
        <dl class="bk-kv">
          <dt>Token</dt><dd>{found.symbol}{found.name ? ` · ${found.name}` : ''}</dd>
          <dt>Decimals</dt><dd>{found.decimals}</dd>
        </dl>
        {#if found.chain === 'solana'}
          <div class="field"><label for="tok-sym">Symbol to show</label><input id="tok-sym" class="input" maxlength="10" bind:value={found.symbol} /></div>
        {/if}
        <button type="button" class="btn" on:click={add}>Add {found.symbol}</button>
      {:else}
        <button class="btn btn--secondary" disabled={busy}>{busy ? 'Checking…' : 'Check token'}</button>
      {/if}
    </form>
  </div>
</section>
