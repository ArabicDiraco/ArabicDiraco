<script lang="ts">
  import { plainColours, type CardRecipe } from '@arabicdiraco/card-studio/recipe';
  import type { BankCard } from '$lib/bank';
  import { cardAssets, cardDigits, cardLook } from '$lib/card';

  /**
   * The face of a Diraco Pay card: last four digits, expiry and holder. A link when href is given.
   * White, or with the design that its holder made (dashboard/card/design).
   */
  export let card: BankCard | null | undefined = null;
  export let holder = '';
  export let href: string | null = null;
  /** The design of a card that isn't ordered yet. */
  export let design: string | null = null;

  $: look = cardLook(card ? card.design : design, card?.holderName ?? holder);
  $: digits = card ? cardDigits(card) : '';
  $: state = card && card.status !== 'active' ? (card.status === 'requested' ? 'Not active yet' : card.status) : '';

  let canvas: HTMLCanvasElement;
  $: if (canvas && look) void draw(canvas, look, digits);
  async function draw(on: HTMLCanvasElement, what: CardRecipe, line: string) {
    // The drawing of a card is only fetched for people who made one.
    const { flatCard } = await import('@arabicdiraco/card-studio/flat');
    const width = Math.min(1400, Math.round((on.clientWidth || 416) * Math.min(3, devicePixelRatio || 1)));
    if (on === canvas && what === look) await flatCard(on, what, cardAssets, '', width, line);
  }
</script>

<svelte:element this={href ? 'a' : 'div'} {href} class="bank-card" class:own={look} class:off={state} aria-label={href ? 'Your Diraco Pay card' : undefined}>
  {#if look}
    <canvas bind:this={canvas} style="background: {plainColours(look)}" aria-hidden="true"></canvas>
    <span class="sr-only">{card ? `Card ending in ${card.last4}, valid thru ${card.expiry}, ` : 'Your card: '}{look.name}</span>
    {#if card && state}<span class="bk-status {card.status}">{state}</span>{/if}
  {:else}
    <div class="bc-top">
      <img src="/brand/arabic-diraco-logo.svg" alt="" class="bc-logo" />
      {#if card && state}<span class="bk-status {card.status}">{state}</span>{:else}<span class="bc-chip"></span>{/if}
    </div>
    <p class="bc-number">{card ? `•••• •••• •••• ${card.last4}` : 'Get your card'}</p>
    <div class="bc-bottom">
      <span><em>{card ? `Valid thru ${card.expiry}` : 'Card holder'}</em><b>{card?.holderName ?? holder}</b></span>
      <span class="bc-pay">{card ? (card.form === 'virtual' ? 'Virtual' : 'Pay') : 'Pay'}</span>
    </div>
  {/if}
</svelte:element>

<style>
  .bank-card { position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; aspect-ratio: 1.586; padding: 1.25rem 1.375rem; border: 1px solid var(--ad-border); border-radius: 1.25rem; background: #ffffff; color: var(--ad-ink); text-decoration: none; transition: border-color 0.2s ease; }
  a.bank-card:hover { border-color: var(--ad-border-strong); }
  .bank-card.off { background: var(--ad-fill); }
  .bank-card.off .bc-number, .bank-card.off .bc-logo { opacity: 0.55; }
  .bc-top, .bc-bottom { position: relative; display: flex; justify-content: space-between; }
  .bc-top { align-items: center; }
  .bc-bottom { align-items: end; }
  .bc-logo { height: 1.875rem; width: auto; }
  .bc-chip { width: 2.25rem; height: 1.625rem; border-radius: 0.375rem; background: #d9dbe0; }
  .bc-number { position: relative; margin: 0; font-family: var(--ad-heading-font); font-weight: 600; font-size: 1.125rem; letter-spacing: 0.04em; }
  .bc-bottom span { display: grid; min-width: 0; }
  .bc-bottom em { font-style: normal; font-size: 0.625rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--ad-muted); }
  .bc-bottom b { font-size: 0.9375rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bc-pay { font-family: var(--ad-heading-font); font-weight: 800; font-size: 1.25rem; }

  /* With an own design the picture is the whole card. */
  .bank-card.own { padding: 0; border: 0; border-radius: 4.2% / 6.7%; }
  .own canvas { width: 100%; height: 100%; border-radius: inherit; }
  .own.off canvas { filter: grayscale(0.9); opacity: 0.85; }
  .own .bk-status { position: absolute; top: 9%; right: 6.6%; }
</style>
