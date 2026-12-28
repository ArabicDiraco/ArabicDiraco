<script lang="ts">
  import { onMount } from 'svelte';
  import { keptCard } from '$lib/banking/myCard';
  import { deviceAccount, watchDevice } from '$lib/invest/deviceStore';
  import { forgetDeviceData, hasPreferences } from '$lib/stores/deviceData';
  import { deviceProfile } from '$lib/stores/deviceProfile';
  import { deviceSaves } from '$lib/stores/deviceSaves';
  import { listeningNow } from '$lib/stores/listening';
  import { readingNow } from '$lib/stores/reading';

  /** What this browser keeps for the website, with a way to delete it. */

  let ready = false;
  let preferences = false;
  let books = 0;
  let sounds = 0;
  let card = false;
  let sure = false;
  let done = false;

  onMount(() => {
    const stop = watchDevice();
    preferences = hasPreferences();
    books = readingNow().length;
    sounds = listeningNow().length;
    card = !!keptCard();
    ready = true;
    return stop;
  });

  $: count = (kinds: string[]) => $deviceSaves.filter((s) => kinds.includes(s.kind)).length;
  $: named = !!($deviceProfile.name || $deviceProfile.picture);
  $: rows = [
    { name: 'Your name and picture', href: '/profile', value: named ? 'Yes' : 'None' },
    { name: 'Saved stories, shows and books', href: '/saved', value: amount(count(['content'])) },
    { name: 'Books you are reading', href: '/books', value: amount(books) },
    { name: 'Episodes and audiobooks you started', href: '/podcasts', value: amount(sounds) },
    { name: 'Stocks and coins you follow', href: '/markets/watchlist', value: amount(count(['stock', 'crypto'])) },
    { name: 'Saved homes', href: '/homenet/wishlist', value: amount(count(['home'])) },
    { name: 'The card you made', href: '/Banking/card', value: card ? 'Yes' : 'None' },
    { name: 'Practice account', href: '/invest/account', value: $deviceAccount ? 'Yes' : 'None' },
    { name: 'Volume, speed and reading settings', href: null, value: preferences ? 'Yes' : 'None' }
  ];
  $: anything = $deviceSaves.length > 0 || !!$deviceAccount || named || preferences || card || books > 0 || sounds > 0;

  const amount = (n: number) => (n ? String(n) : 'None');

  function forget() {
    forgetDeviceData();
    preferences = false;
    books = 0;
    sounds = 0;
    card = false;
    sure = false;
    done = true;
  }
</script>

<section aria-labelledby="kept-h">
  <h2 class="au-section-title" id="kept-h">Kept in this browser</h2>
  <p class="intro">This stays on this device. We can’t see it, and another phone or computer doesn’t have it.</p>

  {#if ready}
    <ul>
      {#each rows as row (row.name)}
        <li>
          {#if row.href}<a href={row.href}>{row.name}</a>{:else}<span>{row.name}</span>{/if}
          <strong>{row.value}</strong>
        </li>
      {/each}
    </ul>

    <div class="act" aria-live="polite">
      {#if done && !anything}
        <p class="ad-alert ad-alert--success">Everything is deleted.</p>
      {:else if sure}
        <p>Your name and picture, your saves, your watchlist, your place in books and episodes, the card you made and your practice account will be gone for good.</p>
        <button type="button" class="ad-btn ad-btn--auto" on:click={forget}>Delete everything</button>
        <button type="button" class="ad-btn ad-btn--outline ad-btn--auto" on:click={() => (sure = false)}>Keep it</button>
      {:else if anything}
        <button type="button" class="ad-btn ad-btn--outline ad-btn--auto" on:click={() => (sure = true)}>Delete what is kept here</button>
      {/if}
    </div>
  {:else}
    <p class="intro" role="status">Looking…</p>
  {/if}
</section>

<style>
  .intro {
    margin: 0.5rem 0 0;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  ul {
    margin: 1.25rem 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.875rem 0;
    border-top: 1px solid var(--ad-line);
  }

  a {
    color: var(--ad-ink);
    text-decoration-color: var(--ad-line);
    text-underline-offset: 3px;
  }

  a:hover {
    text-decoration-color: currentColor;
  }

  strong {
    font-weight: 600;
    color: var(--ad-muted);
  }

  .act {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 1.25rem;
  }

  .act p {
    flex-basis: 100%;
    margin: 0;
    line-height: 1.6;
  }
</style>
