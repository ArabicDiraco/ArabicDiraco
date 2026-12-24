<script lang="ts">
  import { page } from '$app/stores';
  import { invalidate } from '$app/navigation';
  import type { AssetKind } from '$lib/markets/types';
  import { deviceSaves, isKept, toggleSave } from '$lib/stores/deviceSaves';

  export let kind: AssetKind;
  export let symbol: string;
  export let name: string;
  export let watched = false;
  /** small round star (lists) or a labelled button (detail pages) */
  export let compact = false;

  let busy = false;
  let error = '';

  // Members have their watchlist in their account, everybody else in their own browser.
  $: signedIn = !!$page.data.user;
  $: on = signedIn ? watched : isKept($deviceSaves, kind, symbol);
  $: label = on ? `Remove ${name} from your watchlist` : `Add ${name} to your watchlist`;

  async function toggle() {
    if (busy) return;
    if (!signedIn) {
      toggleSave({ kind, id: symbol, title: name });
      return;
    }
    busy = true;
    error = '';
    const next = !watched;
    watched = next;
    try {
      const res = await fetch('/api/markets/watchlist', {
        method: next ? 'POST' : 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind, symbol, name })
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Could not update your watchlist.');
      invalidate('markets:watchlist');
    } catch (e) {
      watched = !next;
      error = e instanceof Error ? e.message : 'Could not update your watchlist.';
    } finally {
      busy = false;
    }
  }
</script>

<button type="button" class="watch" class:compact class:on on:click|preventDefault|stopPropagation={toggle} aria-pressed={on} aria-label={compact ? label : undefined} title={error || label} disabled={busy}>
  <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
  </svg>
  {#if !compact}<span>{on ? 'In watchlist' : 'Add to watchlist'}<span class="sr-only">: {name}</span></span>{/if}
</button>

<style>
  .watch {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    height: 2.5rem;
    padding: 0 1rem;
    border: 0;
    border-radius: 0.5rem;
    background: var(--ad-band);
    color: var(--ad-navy);
    font: inherit;
    font-size: 0.875rem;
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
  }

  .watch:hover {
    background: var(--ad-fill-hover);
  }

  .watch svg {
    width: 1.1rem;
    height: 1.1rem;
    fill: none;
  }

  .watch.on {
    background: var(--ad-navy);
    color: #fff;
  }

  .watch.on svg {
    fill: var(--ad-gold, #e0b252);
    stroke: var(--ad-gold, #e0b252);
  }

  .compact {
    width: 2.25rem;
    height: 2.25rem;
    padding: 0;
    justify-content: center;
    border-radius: 50%;
    background: transparent;
    color: var(--ad-muted);
  }

  .compact:hover {
    background: var(--ad-band);
    color: var(--ad-navy);
  }

  .compact.on {
    background: transparent;
    color: var(--ad-gold, #e0b252);
  }

  .watch:disabled {
    opacity: 0.7;
  }
</style>
