<script lang="ts">
  import { enhance } from '$app/forms';
  import { href, t } from '$lib/i18n/stores';
  import type { HomeNetAgent, HomeNetProperty } from '$lib/types';
  import PhotoInput from './PhotoInput.svelte';

  export let action: string;
  export let property: HomeNetProperty | null = null;
  export let agents: HomeNetAgent[] = [];
  /** Agents are the advisor of their own listings, so they do not choose one. */
  export let isAgent = false;
  export let error: string | undefined = undefined;
  export let cancelHref = '/account/listings';

  // Bound, so a change elsewhere in the form never resets what was typed.
  let f = {
    title: property?.title ?? '',
    purpose: property?.purpose ?? 'buy',
    category: property?.category ?? 'villa',
    price: property?.price ?? null,
    pricePeriod: property?.pricePeriod === 'month' ? 'month' : 'year',
    neighborhood: property?.neighborhood ?? '',
    address: property?.address ?? '',
    bedrooms: property?.bedrooms ?? null,
    bathrooms: property?.bathrooms ?? null,
    kitchens: property?.kitchens ?? 1,
    areaSqft: property?.areaSqft ?? null,
    yearBuilt: property?.yearBuilt ?? null,
    status: property?.status ?? 'active',
    agentId: agents.some((a) => a.id === property?.agentId) ? property?.agentId : '',
    amenities: property?.amenities.join(', ') ?? '',
    description: property?.description ?? '',
    permitNo: property?.permitNo ?? '',
    permitUrl: property?.permitUrl ?? ''
  };
  let kept = property?.images.filter((src) => !src.startsWith('/homenet/art/')) ?? [];
  let sending = false;
</script>

{#if error}<div class="ad-alert ad-alert--error" role="alert">{error}</div>{/if}

<form
  method="POST"
  {action}
  enctype="multipart/form-data"
  class="ad-card lf"
  use:enhance={() => {
    sending = true;
    return async ({ update }) => {
      await update({ reset: false });
      sending = false;
    };
  }}
>
  <div class="hn-form-grid">
    <label class="span-2">
      <span>{$t('Listing title')}</span>
      <input class="ad-input" name="title" maxlength="120" required bind:value={f.title} placeholder={$t('e.g. Palm Jumeirah Signature Waterfront Villa')} />
    </label>

    <label>
      <span>{$t('Purpose')}</span>
      <select class="ad-select" name="purpose" bind:value={f.purpose}>
        <option value="buy">{$t('For sale')}</option>
        <option value="rent">{$t('For rent')}</option>
      </select>
    </label>

    <label>
      <span>{$t('Category')}</span>
      <select class="ad-select" name="category" bind:value={f.category}>
        <option value="villa">{$t('Villa')}</option>
        <option value="apartment">{$t('Apartment')}</option>
        <option value="house">{$t('House')}</option>
        <option value="office">{$t('Office')}</option>
        <option value="plot">{$t('Plot')}</option>
      </select>
    </label>

    <label class:span-2={f.purpose === 'buy'}>
      <span>{$t(f.purpose === 'rent' ? 'Rent (AED)' : 'Price (AED)')}</span>
      <input class="ad-input" type="number" name="price" min="1" required bind:value={f.price} />
    </label>

    {#if f.purpose === 'rent'}
      <label>
        <span>{$t('Rent is per')}</span>
        <select class="ad-select" name="pricePeriod" bind:value={f.pricePeriod}>
          <option value="year">{$t('Year')}</option>
          <option value="month">{$t('Month')}</option>
        </select>
      </label>
    {/if}

    <label>
      <span>{$t('Neighborhood')}</span>
      <input class="ad-input" name="neighborhood" maxlength="80" bind:value={f.neighborhood} placeholder={$t('Palm Jumeirah')} />
    </label>

    <label>
      <span>{$t('Street / Address')}</span>
      <input class="ad-input" name="address" maxlength="160" bind:value={f.address} placeholder={$t('Frond N, Crescent West')} />
    </label>

    <label>
      <span>{$t('Bedrooms')}</span>
      <input class="ad-input" type="number" name="bedrooms" min="0" max="50" bind:value={f.bedrooms} />
    </label>

    <label>
      <span>{$t('Bathrooms')}</span>
      <input class="ad-input" type="number" name="bathrooms" min="0" max="50" bind:value={f.bathrooms} />
    </label>

    <label>
      <span>{$t('Kitchens')}</span>
      <input class="ad-input" type="number" name="kitchens" min="0" max="20" bind:value={f.kitchens} />
    </label>

    <label>
      <span>{$t('Area (sq ft)')}</span>
      <input class="ad-input" type="number" name="areaSqft" min="0" bind:value={f.areaSqft} />
    </label>

    <label>
      <span>{$t('Year built')}</span>
      <input class="ad-input" type="number" name="yearBuilt" min="1900" max="2100" bind:value={f.yearBuilt} />
    </label>

    {#if property}
      <label>
        <span>{$t('Listing status')}</span>
        <select class="ad-select" name="status" bind:value={f.status}>
          <option value="active">{$t('Online')}</option>
          <option value="pending">{$t('Paused')}</option>
          <option value="sold">{$t('Sold')}</option>
          <option value="rented">{$t('Rented')}</option>
        </select>
      </label>
    {/if}

    {#if !isAgent && agents.length > 0}
      <label class:span-2={!property}>
        <span>{$t('Who answers buyers?')}</span>
        <select class="ad-select" name="agentId" bind:value={f.agentId}>
          <option value="">{$t('I sell it myself')}</option>
          {#each agents as a}
            <option value={a.id}>{a.name} ({a.agency})</option>
          {/each}
        </select>
      </label>
    {/if}

    <div class="span-2 lf-photos">
      <span>{$t('Photos (up to 8, the first one is the cover)')}</span>
      {#if kept.length > 0}
        <div class="lf-kept">
          {#each kept as src (src)}
            <figure>
              <img {src} alt="" />
              <input type="hidden" name="keepImage" value={src} />
              <button type="button" aria-label={$t('Remove photo')} on:click={() => (kept = kept.filter((k) => k !== src))}>×</button>
            </figure>
          {/each}
        </div>
      {/if}
      {#if kept.length < 8}<PhotoInput name="photos" max={8 - kept.length} />{/if}
    </div>

    <label class="span-2">
      <span>{$t('Amenities (comma-separated)')}</span>
      <input class="ad-input" name="amenities" maxlength="600" bind:value={f.amenities} placeholder={$t('Private Pool, Sea View, Smart Home, Concierge')} />
    </label>

    <label class="span-2">
      <span>{$t('Description')}</span>
      <textarea class="ad-textarea" name="description" rows="5" maxlength="4000" bind:value={f.description} placeholder={$t('Describe architecture, finishes, views, and neighborhood…')}></textarea>
    </label>

    <label>
      <span>{$t('Permit number (Trakheesi)')}</span>
      <input class="ad-input" dir="ltr" name="permitNo" maxlength="40" autocomplete="off" bind:value={f.permitNo} />
    </label>

    <label>
      <span>{$t('Link in the QR code of the permit (optional)')}</span>
      <input class="ad-input" type="url" dir="ltr" name="permitUrl" maxlength="400" bind:value={f.permitUrl} placeholder="https://dubailand.gov.ae/…" />
    </label>

    <p class="span-2 lf-hint">
      {$t('Dubai asks for a permit number on every property advert. Your home goes online when the number is there and HomeNet approved it.')}
      {#if !isAgent}
        {$t(
          agents.length > 0
            ? 'No number yet? Leave it empty and choose an advisor above: a licensed broker can request it.'
            : 'No number yet? Leave it empty: a licensed broker can request it.'
        )}
      {/if}
    </p>
  </div>

  {#if property?.review === 'approved'}
    <p class="lf-hint">{$t('After a change HomeNet checks this home again before it is back online. A new price or status needs no check.')}</p>
  {/if}

  <div class="hn-form-actions">
    <button type="submit" class="ad-btn" disabled={sending}>{$t(property ? 'Save changes' : 'Send for approval')}</button>
    <a href={$href(cancelHref)} class="ad-btn ad-btn--outline">{$t('Cancel')}</a>
  </div>
</form>

<style>
  .lf {
    margin-top: 1rem;
    padding: clamp(1.1rem, 3vw, 1.75rem);
  }

  .lf-hint {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .hn-form-grid + .lf-hint {
    margin-top: 1rem;
  }

  .lf-photos {
    display: grid;
    gap: 0.6rem;
    font-size: 0.82rem;
    font-weight: 500;
    color: var(--ad-muted);
  }

  .lf-kept {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  figure {
    position: relative;
    margin: 0;
  }

  figure img {
    width: 100px;
    height: 76px;
    border-radius: 12px;
    object-fit: cover;
  }

  figure button {
    position: absolute;
    top: 4px;
    inset-inline-end: 4px;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: 50%;
    background: rgba(18, 20, 23, 0.8);
    color: #ffffff;
    font-size: 1rem;
    line-height: 1;
    cursor: pointer;
  }
</style>
