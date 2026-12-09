<script lang="ts">
  /** Coin logo, or a ticker tile for stocks (the free stock data has no logos). */
  export let symbol: string;
  export let image: string | null | undefined = null;
  export let size = 40;

  let broken = false;

  /** catches images that failed before the page became interactive */
  function check(img: HTMLImageElement) {
    if (img.complete && img.naturalWidth === 0) broken = true;
  }
  $: label = symbol.replace(/[^A-Z0-9]/gi, '').slice(0, symbol.length > 4 ? 3 : 4).toUpperCase();
  const tints = ['#0e2a3f', '#4d74a4', '#6295d1', '#2f7d6d', '#a2603a', '#7b5ea7'];
  $: tint = tints[[...symbol].reduce((n, c) => n + c.charCodeAt(0), 0) % tints.length];
</script>

<span class="mark" style="--s:{size}px; --t:{tint}; --f:{label.length > 3 ? 0.26 : 0.32}" aria-hidden="true">
  {#if image && !broken}
    <img src={image} alt="" loading="lazy" use:check on:error={() => (broken = true)} />
  {:else}
    {label}
  {/if}
</span>

<style>
  .mark {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: var(--s);
    height: var(--s);
    border-radius: 0.6rem;
    background: var(--t);
    color: #fff;
    font-weight: 800;
    font-size: calc(var(--s) * var(--f));
    letter-spacing: -0.02em;
    overflow: hidden;
  }

  .mark:has(img) {
    background: #fff;
    border-radius: 50%;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
</style>
