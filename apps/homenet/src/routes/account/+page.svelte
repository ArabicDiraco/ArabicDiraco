<script lang="ts">
  import { enhance } from '$app/forms';
  import PropertyCard from '$lib/components/PropertyCard.svelte';
  import { href, t } from '$lib/i18n/stores';
  import { savedSearchHref } from '$lib/savedSearch';
  export let data;

  $: tiles = [
    { to: '/wishlist', label: 'Saved homes', n: data.savedCount },
    { to: '/account/listings', label: 'My listings', n: data.listingCount },
    { to: '/account/requests', label: 'Viewing requests', n: data.requestCount },
    { to: '/account/messages', label: 'Chats', n: data.chatCount }
  ];
</script>

<h1>{$t('Hello, {name}', { name: data.profile.displayName })}</h1>

<div class="ov-tiles">
  {#each tiles as tile, i}
    <a class="ad-card" href={$href(tile.to)} style="--i:{i}">
      <strong>{tile.n}</strong>
      <span>{$t(tile.label)}</span>
    </a>
  {/each}
</div>

{#if data.profile.kind === 'agent' && !data.profile.agent?.verified}
  <p class="ad-alert ov-wait">
    {$t('Your agent page is waiting for approval by HomeNet. Until then your listings appear under your own name.')}
  </p>
{/if}

<section>
  <div class="ov-head">
    <h2>{$t('Your saved homes')}</h2>
    {#if data.savedCount > 0}<a href={$href('/wishlist')}>{$t('View all ›')}</a>{/if}
  </div>
  {#if data.saved.length > 0}
    <div class="ov-grid">
      {#each data.saved as p (p.id)}<PropertyCard property={p} showHeart={false} />{/each}
    </div>
  {:else}
    <div class="ac-empty">
      <p>{$t('Tap the heart on a home to keep it here.')}</p>
      <a class="ad-btn" href={$href('/')}>{$t('Explore listings')}</a>
    </div>
  {/if}
</section>

<section>
  <div class="ov-head"><h2>{$t('Your saved searches')}</h2></div>
  {#if data.searches.length > 0}
    <ul>
      {#each data.searches as s (s.id)}
        <li>
          <a href={$href(savedSearchHref(s))}>{s.label}</a>
          <form method="POST" action="?/removeSearch" use:enhance>
            <input type="hidden" name="id" value={s.id} />
            <button class="ad-btn ad-btn--outline">{$t('Remove')}</button>
          </form>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="ac-empty">{$t('Filter the homes on the home page, then choose "Save this search".')}</p>
  {/if}
</section>

<style>
  .ov-tiles {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .ov-tiles a {
    padding: 1.1rem 1.15rem;
  }

  .ov-tiles a:hover {
    transform: translateY(-3px);
  }

  .ov-tiles strong {
    display: block;
    font-family: var(--font-display);
    font-size: 1.8rem;
    color: var(--ad-ink);
  }

  .ov-tiles span {
    font-size: 0.85rem;
    color: var(--ad-muted);
  }

  .ov-wait {
    margin: 1.25rem 0 0;
    background: var(--hn-soft);
  }

  section {
    margin-top: 2.25rem;
  }

  .ov-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 1rem;
  }

  .ov-head h2 {
    font-size: 1.25rem;
  }

  .ov-head a,
  li a {
    font-weight: 600;
    color: var(--hn-action);
  }

  .ov-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
    gap: 1.1rem;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--ad-line);
  }

  @media (max-width: 640px) {
    .ov-tiles {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    .ov-tiles a {
      animation: hn-rise 500ms calc(var(--i) * 70ms) cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }
  }
</style>
