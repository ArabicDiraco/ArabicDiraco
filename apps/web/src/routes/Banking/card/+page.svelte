<script lang="ts">
  import { onMount } from 'svelte';
  import { replaceState } from '$app/navigation';
  import { page } from '$app/stores';
  import { CardMaker, FIRST, cleanName, fromDesign, write, type CardRecipe } from '@arabicdiraco/card-studio';
  import SeoHead from '$components/common/SeoHead.svelte';
  import { cardAssets, cardStickers, keepCard, keptCard, readCard } from '$lib/banking/myCard';
  import { stickers } from '$lib/stickers';
  import { profileNow } from '$lib/stores/deviceProfile';
  import type { PageData } from './$types';

  export let data: PageData;

  const choice = cardStickers.map((name) => ({ name, label: stickers[name].label }));

  let recipe: CardRecipe = fromDesign(FIRST);
  let poster: { phone: string; wide: string } | null = { phone: '/banking/card/first-phone.webp', wide: '/banking/card/first-wide.webp' };
  /** Opened with a link of someone else: their card is not kept as one's own. */
  let shared = false;
  let flat = false;

  onMount(() => {
    const theirs = readCard($page.url.hash.slice(1));
    shared = !!theirs;
    const name = cleanName(profileNow().name).trimEnd();
    const card = theirs ?? keptCard() ?? (name ? { ...recipe, name } : null);
    if (!card) return;
    poster = null;
    recipe = card;
  });

  function keep() {
    if (!shared) keepCard(recipe);
  }
  function makeOwn() {
    shared = false;
    recipe = keptCard() ?? { ...recipe, name: '' };
    replaceState($page.url.pathname, {});
  }
  const link = (card: CardRecipe) => `${$page.url.origin}${$page.url.pathname}#${write(card)}`;
</script>

<SeoHead
  title="Make your card — Arabic Diraco"
  description="Design your own card in 3D: choose a pattern, colours and a finish, put your name on it, turn it round, and save it as a picture or a video."
/>

<div class="au-page maker">
  <a class="ad-back" href="/Banking">Online Banking</a>
  <h1>Make your card</h1>
  <p class="lead">
    {#if flat}Your card lies flat, because this browser can’t show it in 3D. You can save it as a picture.{:else}Drag it round, tap it to see the back, and save it as a picture or a video.{/if}
  </p>

  {#if shared}
    <p class="ad-alert shared">Someone shared this card with you. <button type="button" class="ad-link" on:click={makeOwn}>Make your own</button></p>
  {/if}

  <CardMaker bind:recipe bind:flat assets={cardAssets} {poster} {link} stickers={choice} pictureFirst={!data.diracoPayUrl} on:change={keep}>
    <svelte:fragment slot="save">
      {#if data.diracoPayUrl}
        <!-- The name stays here: at the bank it comes from the account. -->
        <a class="ad-btn ad-btn--auto order" href="{data.diracoPayUrl}/dashboard/card?design={write({ ...recipe, name: '' })}" target="_blank" rel="noopener noreferrer">Use it in Diraco Pay</a>
      {/if}
    </svelte:fragment>
  </CardMaker>

  <p class="note">
    {#if data.diracoPayUrl}
      This is a design, not a bank card. Diraco Pay is <a href="/Banking">still a test version</a>: a card there holds no real money.
    {:else}
      This is a design, not a bank card. Diraco Pay is <a href="/Banking">not open yet</a>, so it can’t be ordered.
    {/if}
    Your card stays in this browser, and you can delete it in <a href="/settings">Settings</a>.
  </p>
</div>

<style>
  .maker {
    --cm-gutter: 0px;
    padding-top: 1.25rem;
  }

  h1 {
    margin: 0.5rem 0 0.375rem;
    font-size: clamp(1.625rem, 3.4vw, 2.25rem);
    line-height: 1.1;
  }

  .lead {
    margin: 0 0 1rem;
    line-height: 1.45;
    color: var(--ad-muted);
  }

  .shared button {
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .order {
    margin-bottom: 0.75rem;
  }

  .note {
    max-width: 40rem;
    margin: 1.75rem 0 0;
    font-size: 0.875rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .note a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  @media (max-width: 640px) {
    .maker {
      --cm-gutter: 1.25rem;
      padding-top: 0.75rem;
      padding-bottom: 1.5rem;
    }

    h1 {
      margin: 0.25rem 0;
    }

    .lead {
      margin-bottom: 0.75rem;
      font-size: 0.9375rem;
    }
  }
</style>
