<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Asset } from '$lib/wallet-core/src/index.js';
  import type { WalletController } from '$lib/wallet/client';

  /** Follows one transaction until the chain has confirmed it. */
  export let ctl: WalletController;
  export let asset: Asset;
  export let hash: string;
  export let onFinal: () => void = () => {};
  let status: 'pending' | 'confirmed' | 'failed' = 'pending';
  let stopped = false;
  onDestroy(() => (stopped = true));
  $: explorer = ctl.explorerTx(asset.chain, hash);

  (async () => {
    for (let i = 0; i < 100 && !stopped; i++) {
      await new Promise((r) => setTimeout(r, i < 10 ? 2000 : 6000));
      const item = (await ctl.activity(asset).catch(() => [])).find((a) => a.hash.toLowerCase() === hash.toLowerCase());
      if (item && item.status !== 'pending') {
        status = item.status;
        onFinal();
        return;
      }
    }
  })();
</script>

<dl class="bk-kv">
  <slot />
  <dt>Status</dt><dd><span class="bk-status {status === 'confirmed' ? 'completed' : status}" data-testid="tx-status">{status}</span></dd>
  <dt>Transaction</dt><dd class="wl-mono">{#if explorer}<a href={explorer} target="_blank" rel="noopener">{hash}</a>{:else}{hash}{/if}</dd>
</dl>
{#if status === 'failed'}<p class="alert alert--error" role="alert">The network ran this transaction but it failed. Your coins did not move; only the network fee was spent.</p>{/if}
