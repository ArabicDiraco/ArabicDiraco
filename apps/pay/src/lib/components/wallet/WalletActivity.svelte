<script lang="ts">
  import type { ActivityItem } from '$lib/wallet-core/src/index.js';
  import type { WalletController } from '$lib/wallet/client';
  import { chainLabel } from '$lib/wallet/networks';
  import { fromUnits } from '$lib/wallet/payment';

  /** Transaction history read from the chains (plus this wallet's own sends), newest first. */
  export let ctl: WalletController;
  export let items: readonly ActivityItem[] | null;
  export let error = '';
  export let limit = 0;
  $: list = items ? (limit ? items.slice(0, limit) : items) : null;
  const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const title = (it: ActivityItem) => {
    if (it.kind === 'swap' && it.bought) return `Swapped ${it.asset.symbol} for ${it.bought.asset.symbol}`;
    if (it.kind === 'supply') return `Deposited ${it.asset.symbol} in Earn`;
    if (it.kind === 'withdraw') return `Withdrew ${it.asset.symbol} from Earn`;
    return `${it.direction === 'in' ? 'Received' : 'Sent'} ${it.asset.symbol}`;
  };
  const short = (h: string) => (h.length > 18 ? `${h.slice(0, 8)}…${h.slice(-6)}` : h);
</script>

{#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
{#if list === null}
  <p class="bk-empty">Reading the chains…</p>
{:else if list.length === 0}
  <p class="bk-empty">No transactions yet.</p>
{:else}
  <ul class="bk-list wl-wrap" data-testid="wallet-activity">
    {#each list as it (it.asset.chain + it.hash + it.direction + (it.asset.token ?? ''))}
      {@const url = ctl.explorerTx(it.asset.chain, it.hash)}
      <li class="bk-row">
        <span class="bk-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">{#if it.kind === 'swap'}<path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />{:else if it.direction === 'in'}<path d="M12 5v14M6 13l6 6 6-6" />{:else}<path d="M12 19V5M6 11l6-6 6 6" />{/if}</svg>
        </span>
        <span class="bk-what">
          <b>{title(it)} · {chainLabel(it.asset.chain)}</b>
          <em>
            {when(it.timestamp)} ·
            <span class="bk-status {it.status === 'confirmed' ? 'completed' : it.status}">{it.status}</span>
            {#if it.confirmations !== undefined}{it.confirmations} conf.{/if}
            · {#if url}<a href={url} target="_blank" rel="noopener">{short(it.hash)}</a>{:else}<span class="wl-mono">{short(it.hash)}</span>{/if}
          </em>
        </span>
        <span class="bk-amt" class:in={it.direction === 'in'}>{it.direction === 'in' ? '+' : '−'}{fromUnits(it.amount, it.asset.decimals, 8)} {it.asset.symbol}</span>
      </li>
    {/each}
  </ul>
{/if}
