<script lang="ts">
  import { enhance } from '$app/forms';
  import type { ActionData, PageData } from './$types';
  import { amountText, ASSET_NAMES, CRYPTO, isCrypto, MONEY } from '$lib/bank';
  import Coin from '$lib/components/bank/Coin.svelte';
  import SandboxNote from '$lib/components/bank/SandboxNote.svelte';
  import BankGate from '$lib/components/bank/BankGate.svelte';

  /** Accounts and crypto wallets: balances, numbers, and opening a new one. */
  export let data: PageData;
  export let form: ActionData;

  $: overview = data.overview;
  $: active = overview?.customer.status === 'active';
  $: accounts = overview?.accounts ?? [];
  let currency = 'USDC';
  let busy = false;
</script>

<svelte:head>
  <title>Accounts — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head">
    <div>
      <h1>Accounts and wallets</h1>
      <p>Money in four currencies and crypto in one place.</p>
    </div>
  </header>

  {#if active && overview}
    <section class="bk-panel" aria-labelledby="list-title">
      <h2 id="list-title">Your accounts</h2>
      <ul class="bk-list">
        {#each accounts as a}
          <li class="bk-row">
            <Coin currency={a.currency} />
            <span class="bk-what">
              <b>{a.name}</b>
              <em>{a.number} · {ASSET_NAMES[a.currency] ?? a.currency}{a.status !== 'active' ? ` · ${a.status}` : ''}</em>
            </span>
            <span class="right">
              <span class="bk-amt">{amountText(a.balance.available, a.currency)} {a.currency}</span>
              <span class="links"><a href="/dashboard/receive?account={a.id}">Receive</a><a href="/dashboard/send?from={a.id}{isCrypto(a.currency) ? '&tab=crypto' : ''}">Send</a></span>
            </span>
          </li>
        {/each}
      </ul>
    </section>

    <section class="bk-grid2">
      <div class="bk-panel">
        <h2>Open an account or wallet</h2>
        {#if form && 'opened' in form && form.opened}<p class="alert alert--success">Your {form.currency} {isCrypto(form.currency ?? '') ? 'wallet' : 'account'} {form.opened} is open.</p>{/if}
        {#if form && 'message' in form && form.message}<p class="alert alert--error">{form.message}</p>{/if}
        <form method="POST" action="?/open" use:enhance={() => { busy = true; return async ({ update }) => { busy = false; await update(); }; }}>
          <fieldset class="field">
            <legend class="label">Money</legend>
            <div class="chips">
              {#each MONEY as c}<label class="chip"><input type="radio" name="currency" value={c} bind:group={currency} /><span>{c}</span></label>{/each}
            </div>
          </fieldset>
          <fieldset class="field">
            <legend class="label">Crypto</legend>
            <div class="chips">
              {#each CRYPTO as c}<label class="chip"><input type="radio" name="currency" value={c} bind:group={currency} /><span>{c}</span></label>{/each}
            </div>
          </fieldset>
          <div class="field">
            <label for="name">Name <span class="opt">(optional)</span></label>
            <input id="name" name="name" class="input" maxlength="80" placeholder="{ASSET_NAMES[currency]} {isCrypto(currency) ? 'wallet' : 'account'}" />
          </div>
          <button class="btn btn--block" disabled={busy}>{busy ? 'Opening…' : `Open ${currency} ${isCrypto(currency) ? 'wallet' : 'account'}`}</button>
        </form>
      </div>
      <div class="bk-panel bk-panel--band about">
        <h2>{isCrypto(currency) ? 'Crypto wallets' : 'Money accounts'}</h2>
        {#if isCrypto(currency)}
          <p>A {ASSET_NAMES[currency]} wallet gets its own receive address{currency === 'USDC' ? ' on Ethereum and on Solana' : currency === 'BTC' ? ' on the Bitcoin network' : ' on Ethereum'}. Send {currency} to any outside address, or exchange it with your money in seconds.</p>
          <p>Crypto wallets have no card; pay with your card from a money account.</p>
        {:else}
          <p>Each account has its own Diraco account number. Receive from other Diraco accounts, pay banks by IBAN, link a card, and exchange with your other currencies.</p>
        {/if}
        <SandboxNote />
      </div>
    </section>
  {:else}
    <BankGate />
  {/if}
</div>

<style>
  .right { display: grid; justify-items: end; gap: 0.125rem; }
  .links { display: flex; gap: 0.75rem; font-size: 0.8125rem; }
  .links a { color: var(--ad-ink); font-weight: 600; }
  fieldset.field { margin: 0 0 1.125rem; padding: 0; border: 0; }
  .label { padding: 0; margin-bottom: 0.375rem; font-size: 0.875rem; font-weight: 600; color: var(--ad-ink); }
  .opt { font-weight: 400; color: var(--ad-muted); }
  .about { display: grid; gap: 0.875rem; }
  .about h2, .about p { margin: 0; }
  .about p { color: var(--ad-muted); font-size: 0.9375rem; }
</style>
