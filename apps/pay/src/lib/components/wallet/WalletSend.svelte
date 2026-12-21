<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { Asset, Balance } from '$lib/wallet-core/src/index.js';
  import type { WalletController } from '$lib/wallet/client';
  import { assetKey, chainLabel } from '$lib/wallet/networks';
  import { AmountError, RecipientError, checkRecipient, fromUnits, parsePaymentRequest, toUnits } from '$lib/wallet/payment';
  import QrScanner from './QrScanner.svelte';

  /** Send: pick coin and network, recipient (type, paste or scan), amount; see the fee; confirm; follow it. */
  export let ctl: WalletController;
  export let balances: readonly Balance[];
  export let initial: string | null = null; // assetKey
  const dispatch = createEventDispatcher<{ sent: void }>();

  $: assets = ctl.assets();
  let key = initial ?? '';
  $: if (!assets.some((a) => assetKey(a) === key)) key = assetKey(assets[0]);
  $: asset = assets.find((a) => assetKey(a) === key) as Asset;
  $: bal = balances.find((b) => assetKey(b.asset) === key);
  $: native = ctl.net.info[asset?.chain]?.native;
  $: nativeBal = balances.find((b) => b.asset.chain === asset?.chain && !b.asset.token);

  let to = '';
  let amount = '';
  let scan = false;
  let busy = false;
  let error = '';
  let step: 'form' | 'confirm' | 'done' = 'form';
  let fee: { fee: bigint; asset: Asset } | null = null;
  let units = 0n;
  let hash = '';
  let status: 'pending' | 'confirmed' | 'failed' = 'pending';
  let confirmations: number | undefined;

  function onCode(e: CustomEvent<string>) {
    scan = false;
    const r = parsePaymentRequest(e.detail, (t) => assets.find((a) => a.token?.toLowerCase() === t?.toLowerCase())?.decimals);
    to = r.address;
    if (r.token) {
      const match = assets.find((a) => a.token?.toLowerCase() === r.token!.toLowerCase());
      if (match) key = assetKey(match);
      else error = 'The code asks for a token that is not in your token list. Add it under Tokens first.';
    }
    if (r.amount) amount = r.amount;
  }

  async function review() {
    error = '';
    try {
      checkRecipient(to, asset.chain);
      units = toUnits(amount, asset.decimals);
      if (bal && !bal.unavailable && units > bal.amount) throw new AmountError(`You have ${fromUnits(bal.amount, asset.decimals)} ${asset.symbol}.`);
      busy = true;
      const q = await ctl.quote(asset, to.trim(), units);
      fee = { fee: q.fee, asset: q.feeAsset };
      if (nativeBal && !nativeBal.unavailable) {
        const needNative = q.fee + (asset.token ? 0n : units);
        if (needNative > nativeBal.amount) throw new AmountError(`Not enough ${native?.symbol} for the network fee. Add some ${native?.symbol} on ${chainLabel(asset.chain)} first.`);
      }
      step = 'confirm';
    } catch (e) {
      error = message(e);
    } finally {
      busy = false;
    }
  }

  async function confirm() {
    error = '';
    busy = true;
    try {
      hash = (await ctl.send(asset, to.trim(), units)).hash;
      step = 'done';
      status = 'pending';
      dispatch('sent');
      void follow();
    } catch (e) {
      error = message(e);
    } finally {
      busy = false;
    }
  }

  async function follow() {
    for (let i = 0; i < 120 && step === 'done'; i++) {
      await new Promise((r) => setTimeout(r, i < 10 ? 2000 : 6000));
      const item = (await ctl.activity(asset).catch(() => [])).find((a) => a.hash.toLowerCase() === hash.toLowerCase());
      if (item) {
        status = item.status;
        confirmations = item.confirmations;
      }
      if (status !== 'pending' && (confirmations ?? 0) >= 3) break;
    }
  }

  function message(e: unknown): string {
    if (e instanceof AmountError || e instanceof RecipientError) return e.message;
    const name = e instanceof Error ? e.name : '';
    if (name === 'InsufficientFundsError') return 'Not enough funds for this amount plus the network fee.';
    if (name === 'NetworkUnavailableError') return `${chainLabel(asset.chain)} could not be reached. Nothing was sent.`;
    if (name === 'FeeLimitError') return 'The network fee is above this wallet’s safety limit. Nothing was sent.';
    if (name === 'WalletLockedError') return 'The wallet locked. Unlock it and try again.';
    return 'The network refused this transaction. Nothing was sent.';
  }

  function reset() {
    step = 'form';
    to = amount = hash = '';
    fee = null;
    confirmations = undefined;
  }
  const max = () => bal && (amount = fromUnits(bal.amount, asset.decimals).replace(/,/g, ''));
  $: explorer = hash ? ctl.explorerTx(asset.chain, hash) : null;
</script>

<section class="bk-panel wl-stack" style="max-width:40rem">
  {#if step === 'form'}
    <h2>Send crypto</h2>
    <form class="wl-stack" on:submit|preventDefault={review}>
      <div class="field">
        <label for="send-asset">Coin and network</label>
        <select id="send-asset" class="input" bind:value={key}>
          {#each assets as a}<option value={assetKey(a)}>{a.symbol} on {chainLabel(a.chain)}</option>{/each}
        </select>
        {#if bal}<span class="hint">Available: {bal.unavailable ? 'unavailable right now' : `${fromUnits(bal.amount, asset.decimals)} ${asset.symbol}`}</span>{/if}
      </div>
      <div class="field">
        <label for="send-to">To ({chainLabel(asset.chain)} address)</label>
        <div class="wl-actions" style="flex-wrap:nowrap">
          <input id="send-to" class="input wl-mono" bind:value={to} autocomplete="off" spellcheck="false" required style="flex:1;min-width:0" />
          <button type="button" class="btn btn--secondary btn--sm" on:click={() => (scan = !scan)}>Scan</button>
        </div>
        <span class="hint">Only send {asset.symbol} on {chainLabel(asset.chain)} to this address. Crypto sent on the wrong network is usually lost.</span>
      </div>
      {#if scan}<QrScanner on:code={onCode} on:close={() => (scan = false)} />{/if}
      <div class="field">
        <label for="send-amount">Amount in {asset.symbol}</label>
        <div class="wl-actions" style="flex-wrap:nowrap">
          <input id="send-amount" class="input" inputmode="decimal" bind:value={amount} placeholder="0.00" required style="flex:1;min-width:0" />
          {#if asset.token && bal && !bal.unavailable}<button type="button" class="btn btn--secondary btn--sm" on:click={max}>Max</button>{/if}
        </div>
      </div>
      {#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
      <button class="btn" disabled={busy}>{busy ? 'Checking fee…' : 'Review'}</button>
    </form>
  {:else if step === 'confirm' && fee}
    <h2>Confirm and send</h2>
    <dl class="bk-kv">
      <dt>Send</dt><dd>{fromUnits(units, asset.decimals)} {asset.symbol}</dd>
      <dt>Network</dt><dd>{chainLabel(asset.chain)}{ctl.net.realMoney ? '' : ' (test)'}</dd>
      <dt>To</dt><dd class="wl-mono">{to.trim()}</dd>
      <dt>Network fee</dt><dd>about {fromUnits(fee.fee, fee.asset.decimals)} {fee.asset.symbol}</dd>
    </dl>
    <p class="wl-muted">Crypto transactions cannot be reversed. Check the address character by character.</p>
    {#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
    <div class="wl-actions">
      <button type="button" class="btn" disabled={busy} on:click={confirm}>{busy ? 'Signing and sending…' : `Send ${asset.symbol}`}</button>
      <button type="button" class="wl-link" disabled={busy} on:click={() => (step = 'form')}>Back</button>
    </div>
  {:else}
    <h2>Sent to the network</h2>
    <dl class="bk-kv">
      <dt>Amount</dt><dd>{fromUnits(units, asset.decimals)} {asset.symbol}</dd>
      <dt>Status</dt><dd><span class="bk-status {status === 'confirmed' ? 'completed' : status}">{status}</span>{#if confirmations !== undefined} · {confirmations} confirmation{confirmations === 1 ? '' : 's'}{/if}</dd>
      <dt>Transaction</dt><dd class="wl-mono">{#if explorer}<a href={explorer} target="_blank" rel="noopener">{hash}</a>{:else}{hash}{/if}</dd>
    </dl>
    <div class="wl-actions"><button type="button" class="btn btn--secondary" on:click={reset}>Send another</button></div>
  {/if}
</section>
