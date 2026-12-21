<script lang="ts">
  import type { Asset, ChainId } from '$lib/wallet-core/src/index.js';
  import type { WalletController } from '$lib/wallet/client';
  import { assetKey, chainLabel } from '$lib/wallet/networks';
  import { buildPaymentUri } from '$lib/wallet/payment';
  import { qrSvg } from '$lib/wallet/qr';

  /** Receive: the account's address for the chosen coin, as text and as a payment QR code. */
  export let ctl: WalletController;
  export let addresses: Partial<Record<ChainId, string>>;
  $: assets = ctl.assets();
  let key = '';
  $: if (!assets.some((a) => assetKey(a) === key)) key = assetKey(assets[0]);
  $: asset = assets.find((a) => assetKey(a) === key) as Asset;
  $: address = addresses[asset.chain] ?? '';
  let amount = '';
  let error = '';
  let uri = '';
  $: {
    error = '';
    try {
      uri = address ? buildPaymentUri(asset, address, { amount, evmChainId: ctl.net.info[asset.chain]?.evmChainId }) : '';
    } catch (e) {
      uri = address ? buildPaymentUri(asset, address, { evmChainId: ctl.net.info[asset.chain]?.evmChainId }) : '';
      error = e instanceof Error ? e.message : '';
    }
  }
  let copied = false;
  async function copy() {
    await navigator.clipboard.writeText(address).catch(() => {});
    copied = true;
    setTimeout(() => (copied = false), 1600);
  }
</script>

<section class="bk-grid2">
  <div class="bk-panel wl-stack">
    <h2>Receive crypto</h2>
    <div class="field">
      <label for="recv-asset">Coin and network</label>
      <select id="recv-asset" class="input" bind:value={key}>
        {#each assets as a}<option value={assetKey(a)}>{a.symbol} on {chainLabel(a.chain)}</option>{/each}
      </select>
    </div>
    <div>
      <p class="wl-muted" style="margin-bottom:.5rem">Your {chainLabel(asset.chain)} address</p>
      <div class="bk-address"><code>{address}</code><button type="button" class="bk-copy" on:click={copy}>{copied ? 'Copied' : 'Copy'}</button></div>
    </div>
    <div class="field">
      <label for="recv-amount">Ask for an amount <span class="opt">(optional)</span></label>
      <input id="recv-amount" class="input" inputmode="decimal" bind:value={amount} placeholder="0.00" />
      {#if error}<span class="error">{error}</span>{/if}
    </div>
    <p class="wl-muted">Only send {asset.symbol} on {chainLabel(asset.chain)} to this address{ctl.net.realMoney ? '' : '. These are test networks: test coins only'}.</p>
  </div>
  <div class="wl-qr">
    {#if uri}{@html qrSvg(uri)}{/if}
    <p class="wl-muted wl-mono" style="margin-top:.75rem;text-align:center" data-testid="payment-uri">{uri}</p>
  </div>
</section>
