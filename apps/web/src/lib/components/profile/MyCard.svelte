<script lang="ts">
  import { onMount } from 'svelte';
  import type { CardRecipe } from '@arabicdiraco/card-studio';
  import { cardAssets, keptCard } from '$lib/banking/myCard';

  /** The card someone made on /Banking/card, flat, with a link to change it. Or the way to make one. */

  let canvas: HTMLCanvasElement;
  let card: CardRecipe | null = null;
  let ready = false;

  onMount(async () => {
    card = keptCard();
    ready = true;
    if (!card) return;
    // The drawing of a card is only fetched for people who have one.
    const { flatCard } = await import('@arabicdiraco/card-studio/flat');
    if (canvas) await flatCard(canvas, card, cardAssets, 'Your name', 960);
  });
</script>

<section class="au-section" aria-labelledby="card-h">
  <div class="au-section-head">
    <h2 class="au-section-title" id="card-h">Your card</h2>
    {#if card}<a class="au-see-all" href="/Banking/card">Change it</a>{/if}
  </div>
  <a class="card" class:none={!card} href="/Banking/card" aria-label={card ? 'Your card: change it' : 'Make your card'}>
    {#if card}
      <canvas bind:this={canvas} width="960" height="605"></canvas>
    {:else}
      <img src="/banking/card/first-phone.webp" alt="" width="1000" height="800" class:wait={!ready} loading="lazy" decoding="async" />
      <span>Make your card</span>
    {/if}
  </a>
</section>

<style>
  .card {
    position: relative;
    display: block;
    max-width: 26rem;
    color: #ffffff;
    text-decoration: none;
  }

  canvas,
  img {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 1.586;
    object-fit: cover;
  }

  canvas {
    border-radius: 4.2% / 6.7%;
    background: var(--ad-fill);
    box-shadow: var(--shadow-lg);
  }

  img {
    border-radius: 16px;
  }

  .wait {
    visibility: hidden;
  }

  span {
    position: absolute;
    left: 1rem;
    bottom: 1rem;
    padding: 0.5rem 1rem;
    border-radius: 999px;
    background: #ffffff;
    font-family: var(--ad-heading-font);
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ad-ink);
  }
</style>
