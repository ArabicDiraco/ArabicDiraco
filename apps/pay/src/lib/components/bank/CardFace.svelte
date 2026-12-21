<script lang="ts">
  import type { BankCard } from '$lib/bank';

  /** The face of a Diraco Pay card: last four digits, expiry and holder. A link when href is given. */
  export let card: BankCard | null | undefined = null;
  export let holder = '';
  export let href: string | null = null;
</script>

<svelte:element this={href ? 'a' : 'div'} {href} class="bank-card" class:off={card && card.status !== 'active'} aria-label={href ? 'Your Diraco Pay card' : undefined}>
  <div class="bc-top">
    <img src="/brand/arabic-diraco-logo.svg" alt="" class="bc-logo" />
    {#if card && card.status !== 'active'}<span class="bk-status {card.status}">{card.status === 'requested' ? 'Not active yet' : card.status}</span>{:else}<span class="bc-chip"></span>{/if}
  </div>
  <p class="bc-number">{card ? `•••• •••• •••• ${card.last4}` : 'Get your card'}</p>
  <div class="bc-bottom">
    <span><em>{card ? `Valid thru ${card.expiry}` : 'Card holder'}</em><b>{card?.holderName ?? holder}</b></span>
    <span class="bc-pay">{card ? (card.form === 'virtual' ? 'Virtual' : 'Pay') : 'Pay'}</span>
  </div>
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
</style>
