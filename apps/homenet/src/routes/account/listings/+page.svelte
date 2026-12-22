<script lang="ts">
  import { href, lang, t } from '$lib/i18n/stores';
  import { formatPrice } from '$lib/types';
  export let data;

  const STATUS = { active: 'Online', pending: 'Paused', sold: 'Sold', rented: 'Rented' };
</script>

<div class="ls-head">
  <h1>{$t('My listings')}</h1>
  {#if data.listings.length > 0}<a class="ad-btn" href={$href('/submit')}>{$t('Add a listing')}</a>{/if}
</div>

{#if data.listings.length === 0}
  <div class="ac-empty">
    <p>{$t('You have no listings yet. Place your home for sale or for rent in a few minutes.')}</p>
    <a class="ad-btn" href={$href('/submit')}>{$t('Add a listing')}</a>
  </div>
{:else}
  <ul>
    {#each data.listings as p (p.id)}
      <li class="ad-card">
        <img src={p.images[0] || '/homenet/art/villa-palm.svg'} alt="" />
        <div>
          <strong>{p.title}</strong>
          <span>{formatPrice(p, $lang)} · {$t(p.purpose === 'rent' ? 'For rent' : 'For sale')}</span>
          <span class="ls-status" class:on={p.status === 'active'}>{$t(STATUS[p.status])}</span>
        </div>
        <div class="ls-actions">
          <a class="ad-btn" href={$href(`/account/listings/${p.id}`)}>{$t('Edit')}</a>
          <a class="ad-btn ad-btn--outline" href={$href(`/properties/${p.slug}`)}>{$t('View')}</a>
        </div>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .ls-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.5rem 1rem;
    margin-bottom: 0.75rem;
  }

  ul {
    display: grid;
    gap: 0.9rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 128px minmax(0, 1fr) auto;
    align-items: center;
    gap: 1rem;
    padding: 0.75rem;
  }

  img {
    width: 100%;
    aspect-ratio: 4 / 3;
    border-radius: 10px;
    object-fit: cover;
  }

  strong,
  span {
    display: block;
    overflow-wrap: anywhere;
  }

  strong {
    color: var(--ad-ink);
  }

  span {
    margin-top: 0.25rem;
    font-size: 0.86rem;
    color: var(--ad-muted);
  }

  .ls-status {
    display: inline-block;
    margin-top: 0.5rem;
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-size: 0.75rem;
    font-weight: 600;
  }

  .ls-status.on {
    background: #e2f4e8;
    color: #1d5a36;
  }

  .ls-actions {
    display: flex;
    gap: 0.5rem;
  }

  @media (max-width: 640px) {
    li {
      grid-template-columns: 96px minmax(0, 1fr);
    }

    .ls-actions {
      grid-column: 1 / -1;
    }

    .ls-actions a {
      flex: 1;
    }
  }
</style>
