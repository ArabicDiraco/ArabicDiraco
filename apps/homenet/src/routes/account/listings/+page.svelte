<script lang="ts">
  import { enhance } from '$app/forms';
  import { href, lang, t } from '$lib/i18n/stores';
  import { formatPrice, LISTING_STATES, listingState } from '$lib/types';
  export let data;
  export let form;
</script>

<div class="ls-head">
  <h1>{$t('My listings')}</h1>
  {#if data.listings.length > 0 || data.advised.length > 0}<a class="ad-btn" href={$href('/submit')}>{$t('Add a listing')}</a>{/if}
</div>

{#if data.listings.length === 0 && data.advised.length === 0}
  <div class="ac-empty">
    <p>{$t('You have no listings yet. Place your home for sale or for rent in a few minutes.')}</p>
    <a class="ad-btn" href={$href('/submit')}>{$t('Add a listing')}</a>
  </div>
{:else}
  <ul>
    {#each data.listings as p (p.id)}
      {@const state = listingState(p)}
      <li class="ad-card">
        <img src={p.images[0] || '/homenet/art/villa-palm.svg'} alt="" />
        <div>
          <strong>{p.title}</strong>
          <span>{formatPrice(p, $lang)} · {$t(p.purpose === 'rent' ? 'For rent' : 'For sale')}</span>
          <span class="ls-status" class:on={state === 'online'} class:wait={state === 'waiting'} class:no={state === 'refused'}>
            {$t(LISTING_STATES[state])}
          </span>
          {#if state === 'refused' && p.reviewNote}<span class="ls-note">{p.reviewNote}</span>{/if}
          {#if state === 'waiting' && !p.permitNo}
            <span class="ls-note">{$t('The permit number is still missing. Without it a home cannot go online.')}</span>
          {/if}
        </div>
        <div class="ls-actions">
          <a class="ad-btn" href={$href(`/account/listings/${p.id}`)}>{$t('Edit')}</a>
          <a class="ad-btn ad-btn--outline" href={$href(`/properties/${p.slug}`)}>{$t('View')}</a>
        </div>
      </li>
    {/each}
  </ul>
{/if}

{#if data.advised.length > 0}
  <h2>{$t('Homes that chose you as advisor')}</h2>
  <p class="ls-lead">{$t('Add the permit number of the Dubai Land Department. HomeNet then checks the home and puts it online.')}</p>
  <ul>
    {#each data.advised as p (p.id)}
      {@const state = listingState(p)}
      <li class="ad-card">
        <img src={p.images[0] || '/homenet/art/villa-palm.svg'} alt="" />
        <div>
          <strong>{p.title}</strong>
          <span>{formatPrice(p, $lang)} · {$t(p.purpose === 'rent' ? 'For rent' : 'For sale')}</span>
          <span class="ls-status" class:on={state === 'online'} class:wait={state === 'waiting'} class:no={state === 'refused'}>
            {$t(LISTING_STATES[state])}
          </span>
        </div>
        <div class="ls-actions">
          <a class="ad-btn" href={$href(`/properties/${p.slug}#chat`)}>{$t('Message the owner')}</a>
          <a class="ad-btn ad-btn--outline" href={$href(`/properties/${p.slug}`)}>{$t('View')}</a>
        </div>
        <form method="POST" action="?/permit" class="ls-permit" use:enhance={() => ({ update }) => update({ reset: false })}>
          <input type="hidden" name="id" value={p.id} />
          <label>
            <span>{$t('Permit number (Trakheesi)')}</span>
            <input class="ad-input" dir="ltr" name="permitNo" maxlength="40" required autocomplete="off" value={p.permitNo} />
          </label>
          <label>
            <span>{$t('Link in the QR code of the permit (optional)')}</span>
            <input class="ad-input" type="url" dir="ltr" name="permitUrl" maxlength="400" value={p.permitUrl} placeholder="https://dubailand.gov.ae/…" />
          </label>
          <button class="ad-btn">{$t('Save')}</button>
          {#if form?.id === p.id}
            {#if form.error}<p class="ad-alert ad-alert--error" role="alert">{form.error}</p>{/if}
            {#if form.saved}<p class="ad-alert ad-alert--success" role="status">{$t('Saved. HomeNet checks the home now.')}</p>{/if}
          {/if}
        </form>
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

  .ls-status.wait {
    background: var(--hn-soft);
    color: #7a4a00;
  }

  .ls-status.no {
    background: #fef2f2;
    color: #991b1b;
  }

  .ls-note {
    white-space: pre-line;
  }

  h2 {
    margin-top: 2.25rem;
    font-size: 1.25rem;
  }

  .ls-lead {
    margin: 0.4rem 0 1rem;
    color: var(--ad-muted);
    line-height: 1.55;
  }

  .ls-permit {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) auto;
    align-items: end;
    gap: 0.75rem;
  }

  .ls-permit p {
    grid-column: 1 / -1;
    margin: 0;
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

    .ls-permit {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
