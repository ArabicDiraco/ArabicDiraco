<script lang="ts">
  import { enhance } from '$app/forms';
  import type { ActionData, PageData } from './$types';
  import { amountText, ASSET_NAMES, isCrypto, NETWORK_NAMES } from '$lib/bank';
  import Coin from '$lib/components/bank/Coin.svelte';
  import SandboxNote from '$lib/components/bank/SandboxNote.svelte';
  import BankGate from '$lib/components/bank/BankGate.svelte';

  /** Receive money or crypto: pick an account or wallet, share its number or address. */
  export let data: PageData;
  export let form: ActionData;

  $: overview = data.overview;
  $: active = overview?.customer.status === 'active';
  $: accounts = overview?.accounts ?? [];
  $: account = accounts.find((a) => a.id === data.accountId);
  $: receive = data.receive;
  let network = '';
  $: if (receive && !receive.addresses.some((a) => a.network === network)) network = receive.addresses[0]?.network ?? '';
  $: address = receive?.addresses.find((a) => a.network === network)?.address ?? '';

  let copied = '';
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      copied = text;
      setTimeout(() => (copied = ''), 1800);
    } catch {
      copied = '';
    }
  }
  let busy = false;
</script>

<svelte:head>
  <title>Receive — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head">
    <div>
      <h1>Receive</h1>
      <p>Share your account number for money, or your wallet address for crypto.</p>
    </div>
  </header>

  {#if active && overview}
    <nav class="bk-tiles pick" aria-label="Choose account">
      {#each accounts as a}
        <a class="bk-tile" class:on={a.id === data.accountId} href="?account={a.id}" aria-current={a.id === data.accountId ? 'true' : undefined} data-sveltekit-noscroll>
          <span class="bk-asset"><Coin currency={a.currency} />{a.name}</span>
          <b>{amountText(a.balance.available, a.currency)}</b>
          <em>{a.currency}</em>
        </a>
      {/each}
    </nav>

    {#if receive && account}
      <section class="bk-grid2">
        <div class="bk-panel">
          {#if receive.isCrypto}
            <h2>Your {ASSET_NAMES[receive.currency]} address</h2>
            {#if receive.addresses.length > 1}
              <div class="bk-seg nets" role="group" aria-label="Network">
                {#each receive.addresses as a}
                  <button type="button" class:on={a.network === network} aria-pressed={a.network === network} on:click={() => (network = a.network)}>{NETWORK_NAMES[a.network]}</button>
                {/each}
              </div>
            {/if}
            <p class="label">{receive.currency} on {NETWORK_NAMES[network]}</p>
            <div class="bk-address"><code>{address}</code><button type="button" class="bk-copy" on:click={() => copy(address)}>{copied === address ? 'Copied' : 'Copy'}</button></div>
            <p class="warn">Only send <b>{receive.currency}</b> on the <b>{NETWORK_NAMES[network]}</b> network to this address. Other assets or networks can be lost.</p>
          {:else}
            <h2>Your {receive.currency} account</h2>
            <dl class="bk-kv">
              <dt>Account number</dt><dd>{receive.accountNumber} <button type="button" class="bk-copy" on:click={() => copy(receive?.accountNumber ?? '')}>{copied === receive.accountNumber ? 'Copied' : 'Copy'}</button></dd>
              <dt>Name</dt><dd>{overview.customer.legalName}</dd>
              <dt>Currency</dt><dd>{ASSET_NAMES[receive.currency]}</dd>
            </dl>
            <p class="note">{receive.note}</p>
          {/if}
        </div>

        <div class="bk-panel bk-panel--band side">
          {#if receive.isCrypto}
            <h2>Test deposit</h2>
            <p>In the sandbox nothing arrives from a real network. Make a test deposit to see how receiving works.</p>
            {#if form && 'deposited' in form && form.deposited}<p class="alert alert--success">{form.deposited} arrived on your wallet.</p>{/if}
            {#if form && 'message' in form && form.message}<p class="alert alert--error">{form.message}</p>{/if}
            <form method="POST" action="?/deposit" use:enhance={() => { busy = true; return async ({ update }) => { busy = false; await update({ reset: false }); }; }}>
              <input type="hidden" name="accountId" value={account.id} />
              <input type="hidden" name="network" value={network} />
              <div class="field">
                <label for="amount">Amount in {receive.currency}</label>
                <input id="amount" name="amount" class="input" inputmode="decimal" required placeholder={receive.currency === 'BTC' ? '0.01' : receive.currency === 'ETH' ? '0.5' : '100'} />
              </div>
              <button class="btn btn--block" disabled={busy}>{busy ? 'Receiving…' : `Receive test ${receive.currency}`}</button>
            </form>
          {:else}
            <h2>Other ways to add money</h2>
            <p>Exchange from another currency or from crypto, or ask a Diraco customer to send to your account number.</p>
            <a href="/dashboard/send?tab=exchange&to={account.id}" class="btn btn--secondary">Exchange into {receive.currency}</a>
          {/if}
          <SandboxNote />
        </div>
      </section>
    {:else}
      <p class="bk-empty">This account can’t be shown right now.</p>
    {/if}
  {:else}
    <BankGate />
  {/if}
</div>

<style>
  .pick .bk-tile.on { outline: 2px solid var(--ad-ink); outline-offset: -2px; }
  .nets { width: max-content; max-width: 100%; margin-bottom: 1rem; }
  .label { margin: 0 0 0.5rem; font-size: 0.875rem; font-weight: 600; }
  .warn { margin: 0.875rem 0 0; font-size: 0.8125rem; color: #5b4a2c; }
  .note { margin: 1rem 0 0; font-size: 0.875rem; color: var(--ad-muted); }
  .bk-kv .bk-copy { margin-left: 0.5rem; }
  .side { display: grid; gap: 0.875rem; align-content: start; }
  .side h2, .side p { margin: 0; }
  .side > p { color: var(--ad-muted); font-size: 0.9375rem; }
  .side form { display: grid; }
</style>
