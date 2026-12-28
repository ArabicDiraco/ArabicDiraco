<script lang="ts">
  import { enhance } from '$app/forms';
  import { CardMaker, FIRST, fromDesign, type CardRecipe } from '@arabicdiraco/card-studio';
  import { cardAssets, cardLook, cardStickers, designText, printedName } from '$lib/card';
  import BankGate from '$lib/components/bank/BankGate.svelte';
  import SandboxNote from '$lib/components/bank/SandboxNote.svelte';
  import type { ActionData, PageData } from './$types';

  /** The 3D card maker, for a card of the bank: the name on it is the holder's, and the design goes with the card. */
  export let data: PageData;
  export let form: ActionData;

  $: active = data.overview?.customer.status === 'active';
  const card = data.card;
  // The bank prints the customer's name on a personal card, and on a business card the name of the person.
  const customer = data.overview?.customer;
  const name = card?.holderName ?? printedName((customer?.type === 'business' ? data.user?.displayName : customer?.legalName) ?? '');
  let recipe: CardRecipe = cardLook(data.design ?? card?.design, name) ?? fromDesign(FIRST, { name });
  let flat = false;
  let busy = false;
  const words = { made: 'Diraco Pay', not: 'This is a test card. It holds no real money.' };
</script>

<svelte:head>
  <title>Design your card — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page design">
  <header class="bk-head">
    <div>
      <a class="back" href="/dashboard/card"><span aria-hidden="true">‹</span> Card</a>
      <h1>Design your card</h1>
      <p>{flat ? 'Your card lies flat, because this browser can’t show it in 3D.' : 'Drag it round, or tap it to see the back.'}</p>
    </div>
  </header>

  {#if active}
    <CardMaker bind:recipe bind:flat assets={cardAssets} stickers={cardStickers} {words} fixedName pictureFirst={false}>
      <div slot="save" class="use">
        {#if form?.message}<p class="alert alert--error" role="alert">{form.message}</p>{/if}
        {#if card}
          <form method="POST" use:enhance={() => { busy = true; return async ({ update }) => { await update({ reset: false }); busy = false; }; }}>
            <input type="hidden" name="id" value={card.id} />
            <input type="hidden" name="design" value={designText(recipe)} />
            <button class="btn" disabled={busy}>{busy ? 'One moment…' : `Use it on card •••• ${card.last4}`}</button>
          </form>
        {:else}
          <a class="btn" href="/dashboard/card?design={designText(recipe)}">Order this card</a>
        {/if}
        <p>Or keep it as a picture. The digits of your card are never on it.</p>
      </div>
    </CardMaker>
    <SandboxNote />
  {:else}
    <BankGate />
  {/if}
</div>

<style>
  .design { --cm-top: var(--topbar); }
  .back { display: inline-block; margin-bottom: 0.375rem; font-size: 0.875rem; font-weight: 600; color: var(--ad-muted); text-decoration: none; }
  .back:hover { color: var(--ad-ink); }
  .use { display: grid; gap: 0.75rem; justify-items: start; margin-bottom: 0.75rem; }
  .use p { margin: 0; font-size: 0.875rem; color: var(--ad-muted); }
  .use .alert { color: inherit; }

  /* On a phone the card goes from edge to edge. */
  @media (max-width: 640px) {
    .design { --cm-gutter: var(--gutter); gap: 1rem; }
    .use, .use form, .use .btn { width: 100%; }
  }
</style>
