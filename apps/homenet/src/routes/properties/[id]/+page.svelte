<script lang="ts">
  import { enhance } from '$app/forms';
  import Icon from '$lib/components/Icon.svelte';
  import Seo from '$lib/components/Seo.svelte';
  import QrCode from '$lib/components/QrCode.svelte';
  import Report from '$lib/components/Report.svelte';
  import { page } from '$app/stores';
  import { reveal } from '$lib/actions/reveal';
  import { loginHref, toggleSaved } from '$lib/favorites';
  import { href, lang, t } from '$lib/i18n/stores';
  import { formatAed, formatPrice, LISTING_STATES, placeName } from '$lib/types';

  export let data;
  export let form;

  $: property = data.property;
  $: gallery = property.images.length ? property.images : ['/homenet/art/villa-palm.svg'];
  $: sidePhotos = gallery.slice(1, 5);
  $: livingSqm = Math.round(property.areaSqft * 0.092903);
  $: pricePerSqm = livingSqm > 0 ? Math.round(property.price / livingSqm) : null;
  $: phone = property.agent ? property.agent.phone : data.seller?.phone;
  /** The owner writes to the advisor and the advisor to the owner; others to whoever answers for the home. */
  $: partner = data.isOwner ? property.agent?.name : data.ownerName;
  $: gone = property.status === 'sold' || property.status === 'rented';
  $: rooms = [
    { label: 'Bedrooms', n: property.bedrooms },
    { label: 'Bathrooms', n: property.bathrooms },
    { label: 'Kitchens', n: property.kitchens }
  ].filter((r) => r.n > 0);
  $: displayAddress = (() => {
    const addr = (property.address || '').trim();
    const parts = [addr];
    if (property.neighborhood && !addr.toLowerCase().includes(property.neighborhood.toLowerCase())) {
      parts.push(property.neighborhood);
    }
    if (property.city && !addr.toLowerCase().includes(property.city.toLowerCase())) {
      parts.push(property.city);
    }
    return parts.filter(Boolean).join($lang === 'ar' ? '، ' : ', ');
  })();

  const KINDS: Record<string, string> = { apartment: 'Apartment', house: 'House', villa: 'House' };
  /** For search engines. */
  $: facts = {
    '@type': 'RealEstateListing',
    name: property.title,
    url: `${data.siteOrigin}/${$lang}/properties/${property.slug}`,
    datePosted: property.createdAt.slice(0, 10),
    image: property.images.map((src) => new URL(src, data.siteOrigin).href),
    offers: {
      '@type': 'Offer',
      price: property.price,
      priceCurrency: 'AED',
      businessFunction: `http://purl.org/goodrelations/v1#${property.purpose === 'rent' ? 'LeaseOut' : 'Sell'}`,
      availability: `https://schema.org/${gone ? 'SoldOut' : 'InStock'}`
    },
    about: {
      '@type': KINDS[property.category] ?? 'Place',
      name: property.title,
      address: {
        '@type': 'PostalAddress',
        streetAddress: property.address || undefined,
        addressLocality: placeName(property, $lang),
        addressCountry: 'AE'
      },
      ...(KINDS[property.category] && {
        numberOfBedrooms: property.bedrooms,
        numberOfBathroomsTotal: property.bathrooms,
        yearBuilt: property.yearBuilt ?? undefined,
        floorSize: property.areaSqft > 0 ? { '@type': 'QuantitativeValue', value: property.areaSqft, unitCode: 'FTK' } : undefined
      })
    }
  };

  let saved = data.isFavorite;
  $: if (property.id) saved = data.isFavorite;

  const blank = { name: '', email: '', phone: '', preferredDate: '', message: '' };
  let inquiry = { ...blank, ...(form && 'values' in form ? form.values : {}) };

  let lightboxIndex: number | null = null;
  let copied = false;
  let showPhone = false;

  async function toggleFavorite() {
    const result = await toggleSaved(new Set(saved ? [property.id] : []), property.id, !!data.member, (next) => {
      saved = next.has(property.id);
    });
    saved = result.has(property.id);
  }

  async function shareListing() {
    const shareUrl = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: property.title, url: shareUrl }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    copied = true;
    setTimeout(() => (copied = false), 2200);
  }

  /** Written the same way as on the market page. */
  const percent = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
</script>

<Seo
  title="{property.title} | {property.city} | {$t('HomeNet')} (homenet.ae)"
  description={property.description ||
    $t('{title} in {city}, {price} on HomeNet.', { title: property.title, city: property.city, price: formatPrice(property, $lang) })}
  image={property.images[0]}
  hidden={!data.online || property.example}
  {facts}
/>

<div class="hn-container pp-page">
  <!-- Breadcrumb & Quick Actions Bar -->
  <div class="pp-topbar">
    <nav class="pp-crumbs" aria-label={$t('Breadcrumb')}>
      <a href={$href('/')}>{$t('HomeNet')}</a>
      <span>›</span>
      <a href={$href(`/?purpose=${property.purpose}`)}>{$t(property.purpose === 'rent' ? 'Rent' : 'Buy')}</a>
      <span>›</span>
      <a href={$href(`/?city=${encodeURIComponent(property.city)}`)}>{property.city}</a>
      {#if property.neighborhood}
        <span>›</span>
        <span>{property.neighborhood}</span>
      {/if}
    </nav>

    <div class="pp-top-actions">
      <button type="button" class="pp-icon-btn" class:saved on:click={toggleFavorite}>
        <Icon name="heart" size={16} solid={saved} />
        <span>{$t(saved ? 'Saved' : 'Save')}</span>
      </button>
      <button type="button" class="pp-icon-btn" on:click={shareListing}>
        <span>{$t(copied ? 'Copied' : 'Share')}</span>
      </button>
    </div>
  </div>

  {#if property.example}
    <p class="ad-alert pp-notice">{$t('This is an example to show how HomeNet works. This home, its price and its advisor are not real.')}</p>
  {/if}
  {#if data.ownState && data.ownState !== 'online'}
    <div class="ad-alert pp-notice">
      <strong>{$t(LISTING_STATES[data.ownState])}</strong>
      {#if data.ownState === 'waiting'}
        <p>{$t('HomeNet is checking this home. Until it is approved, visitors cannot see it.')}</p>
        {#if !property.permitNo}<p>{$t('The permit number is still missing. Without it a home cannot go online.')}</p>{/if}
      {:else if data.ownState === 'refused'}
        {#if property.reviewNote}<p class="pp-reason">{property.reviewNote}</p>{/if}
        <p>{$t('Visitors cannot see this home. Change it and save it to send it in again.')}</p>
      {:else if data.ownState === 'paused'}
        <p>{$t('This home is paused, so visitors cannot see it.')}</p>
      {/if}
    </div>
  {:else if gone}
    <p class="ad-alert pp-notice">{$t(property.status === 'sold' ? 'This home is sold.' : 'This home is rented out.')}</p>
  {/if}

  <!-- 5-Photo Mosaic Gallery -->
  <section class="pp-mosaic" class:single={gallery.length === 1}>
    <button type="button" class="pp-mosaic-main" on:click={() => (lightboxIndex = 0)}>
      {#key property.id}<img class="hn-photo" src={gallery[0]} alt={property.title} />{/key}
      <span class="pp-photo-count">{$t('All photos ({n})', { n: gallery.length })}</span>
    </button>

    {#if sidePhotos.length > 0}
      <div class="pp-mosaic-side pp-mosaic-side--{sidePhotos.length}">
        {#each sidePhotos as img, i}
          <button type="button" class="pp-mosaic-tile" on:click={() => (lightboxIndex = i + 1)}>
            <img src={img} alt={$t('{title} view {n}', { title: property.title, n: i + 2 })} loading="lazy" />
          </button>
        {/each}
      </div>
    {/if}
  </section>

  <!-- 2-Column Main Detail + Sticky Advisor Sidebar -->
  <div class="pp-grid">
    <div class="pp-main">
      <!-- Header Block (Title, Address, Price, Key Specs) -->
      <header class="pp-header">
        <div class="pp-badges">
          <span class="pp-badge pp-badge--amber">{$t(property.purpose === 'rent' ? 'For rent' : 'For sale')}</span>
          <span class="pp-badge">{$t(property.category)}</span>
          {#if gone}<span class="pp-badge">{$t(property.status)}</span>{/if}
        </div>

        <h1>{property.title}</h1>
        <p class="pp-address">{displayAddress}</p>

        <!-- Key Specs Bar (inline icons) -->
        <div class="pp-key-specs">
          {#if livingSqm > 0}
            <div class="pp-spec-pill">
              <strong>{livingSqm} {$lang === 'ar' ? 'م²' : 'm²'}</strong>
              <span>{$t('({sqft} sq ft) living', { sqft: property.areaSqft.toLocaleString('en-US') })}</span>
            </div>
          {/if}
          {#if property.bedrooms > 0}
            <div class="pp-spec-pill">
              <strong>{property.bedrooms}</strong>
              <span>{$t(property.bedrooms === 1 ? 'bedroom' : 'bedrooms')}</span>
            </div>
          {/if}
          {#if property.bathrooms > 0}
            <div class="pp-spec-pill">
              <strong>{property.bathrooms}</strong>
              <span>{$t(property.bathrooms === 1 ? 'bathroom' : 'bathrooms')}</span>
            </div>
          {/if}
          {#if property.yearBuilt}
            <div class="pp-spec-pill">
              <strong>{property.yearBuilt}</strong>
              <span>{$t('built')}</span>
            </div>
          {/if}
        </div>

        <div class="pp-price-row">
          <span class="pp-price">{formatPrice(property, $lang)}</span>
          <span class="pp-price-note">
            {$t(property.purpose === 'buy' ? 'asking price' : 'rental rate')}
            {#if pricePerSqm && property.purpose === 'buy'}
              · {$t('AED {n} / m²', { n: pricePerSqm.toLocaleString('en-US') })}
            {/if}
          </span>
          {#if property.purpose === 'buy'}
            <a class="pp-calc-link" href={$href(`/mortgage?price=${property.price}`)}>{$t('Calculate mortgage ›')}</a>
          {/if}
        </div>
      </header>

      {#if property.description}
        <section class="pp-section" use:reveal>
          <h2>{$t('Description')}</h2>
          <p class="pp-desc">{property.description}</p>
        </section>
      {/if}

      <!-- Characteristics Table ("Kenmerken") -->
      <section class="pp-section" use:reveal>
        <h2>{$t('Characteristics')}</h2>

        <div class="pp-spec-group">
          <h3>{$t('Transfer & pricing')}</h3>
          <dl class="pp-table">
            <div>
              <dt>{$t(property.purpose === 'rent' ? 'Rent' : 'Asking price')}</dt>
              <dd>{formatPrice(property, $lang)}</dd>
            </div>
            {#if pricePerSqm && property.purpose === 'buy'}
              <div>
                <dt>{$t('Price per m²')}</dt>
                <dd>{$t('AED {n} / m²', { n: pricePerSqm.toLocaleString('en-US') })}</dd>
              </div>
            {/if}
            <div>
              <dt>{$t('Listing type')}</dt>
              <dd>{$t(property.purpose === 'rent' ? 'For rent' : 'For sale')}</dd>
            </div>
          </dl>
        </div>

        <div class="pp-spec-group">
          <h3>{$t('Building & dimensions')}</h3>
          <dl class="pp-table">
            <div>
              <dt>{$t('Property category')}</dt>
              <dd style="text-transform: capitalize;">{$t(property.category)}</dd>
            </div>
            {#if livingSqm > 0}
              <div>
                <dt>{$t('Living area')}</dt>
                <dd>{$t('{sqm} m² ({sqft} sq ft)', { sqm: livingSqm, sqft: property.areaSqft.toLocaleString('en-US') })}</dd>
              </div>
            {/if}
            {#each rooms as r}
              <div>
                <dt>{$t(r.label)}</dt>
                <dd>{r.n}</dd>
              </div>
            {/each}
            {#if property.yearBuilt}
              <div>
                <dt>{$t('Year built')}</dt>
                <dd>{property.yearBuilt}</dd>
              </div>
            {/if}
          </dl>
        </div>

        <div class="pp-spec-group">
          <h3>{$t('Location & neighborhood')}</h3>
          <dl class="pp-table">
            <div>
              <dt>{$t('City')}</dt>
              <dd>{property.city}</dd>
            </div>
            {#if property.neighborhood}
              <div>
                <dt>{$t('Neighborhood')}</dt>
                <dd>{property.neighborhood}</dd>
              </div>
            {/if}
            {#if property.address}
              <div>
                <dt>{$t('Address')}</dt>
                <dd>{property.address}</dd>
              </div>
            {/if}
          </dl>
        </div>

        {#if data.market}
          <div class="pp-spec-group">
            <h3>{$t('Real figures for {area}', { area: data.market.name })}</h3>
            <dl class="pp-table">
              <div>
                <dt>{$t('Price per sq ft')}</dt>
                <dd>{formatAed(data.market.price, $lang)} <small>{$t('Dubai: {n}', { n: formatAed(data.market.city.price, $lang) })}</small></dd>
              </div>
              <div>
                <dt>{$t('Rent per sq ft a year')}</dt>
                <dd>{formatAed(data.market.rent, $lang)} <small>{$t('Dubai: {n}', { n: formatAed(data.market.city.rent, $lang) })}</small></dd>
              </div>
              <div>
                <dt>{$t('Yield after service charge')}</dt>
                <dd>{percent(data.market.net)}% <small>{$t('Dubai: {n}', { n: `${percent(data.market.city.net)}%` })}</small></dd>
              </div>
            </dl>
            <p class="pp-source">
              {$t('Averages of finished apartments, from {n} registered sales. Source: Taza (taza.ae), Dubai Land Department open data.', { n: data.market.sales.toLocaleString('en-US') })}
              <a href={$href('/market')}>{$t('All areas and sources')}</a>
            </p>
          </div>
        {/if}

        {#if property.permitNo}
          <div class="pp-spec-group">
            <h3>{$t('Permit')}</h3>
            <div class="pp-permit">
              {#if data.permitCode}
                <a href={property.permitUrl} target="_blank" rel="noopener noreferrer" class="pp-qr">
                  <QrCode rows={data.permitCode} label={$t('QR code of the permit')} />
                </a>
              {/if}
              <div>
                <p>{$t('Permit number')} <strong><bdi dir="ltr">{property.permitNo}</bdi></strong></p>
                <p class="pp-source">
                  {$t('Permit of the Dubai Land Department (Trakheesi) for this advert.')}
                  {#if property.permitUrl}
                    <a href={property.permitUrl} target="_blank" rel="noopener noreferrer">{$t('Check it at the Dubai Land Department')}</a>
                  {/if}
                </p>
              </div>
            </div>
          </div>
        {/if}

        {#if property.amenities.length > 0}
          <div class="pp-spec-group">
            <h3>{$t('Amenities & features')}</h3>
            <div class="pp-amenities">
              {#each property.amenities as item}
                <span class="pp-amenity-chip">{item}</span>
              {/each}
            </div>
          </div>
        {/if}
      </section>
    </div>

    <!-- Sticky Advisor Sidebar -->
    <aside class="pp-sidebar">
      <div class="pp-side-card">
        {#if property.agent}
          <div class="pp-agent-head">
            <img src={property.agent.avatarUrl || '/icons/user.png'} alt={property.agent.name} />
            <div>
              <a href={$href(`/agents/${property.agent.id}`)} class="pp-agent-name">{property.agent.name}</a>
              <span class="pp-agent-agency">{property.agent.agency || property.agent.role}</span>
              {#if property.agent.licenceNo}
                <span class="pp-agent-agency">{$t('RERA licence {n}', { n: property.agent.licenceNo })}</span>
              {/if}
            </div>
          </div>
        {:else if data.seller}
          <div class="pp-agent-head">
            <img src={data.seller.avatarUrl} alt={data.seller.displayName} />
            <div>
              <a href={$href(`/sellers/${data.seller.id}`)} class="pp-agent-name">{data.seller.displayName}</a>
              <span class="pp-agent-agency">{$t(property.purpose === 'rent' ? 'Private landlord' : 'Private seller')}</span>
            </div>
          </div>
        {/if}
        {#if property.agent || (phone && !gone)}
          <div class="pp-agent-btns">
            {#if phone && !gone}
              {#if showPhone}
                <a class="pp-phone-btn" href="tel:{phone.replace(/[^+\d]/g, '')}"><bdi dir="ltr">{phone}</bdi></a>
              {:else}
                <button type="button" class="pp-phone-btn" on:click={() => (showPhone = true)}>{$t('Show phone number')}</button>
              {/if}
            {/if}
            {#if property.agent}
              <a href={$href(`/agents/${property.agent.id}`)} class="pp-outline-btn">{$t('View advisor profile')}</a>
            {/if}
          </div>
        {/if}

        {#if data.isOwner}
          <a class="ad-btn pp-owner" href={$href(`/account/listings/${property.id}`)}>{$t('Edit your listing')}</a>
        {/if}

        {#if data.canChat}
          <div class="pp-divider"></div>
          <h3 id="chat">{partner ? $t('Message to {name}', { name: partner }) : $t('Send a message')}</h3>
          {#if data.member}
            {#if form?.chatError}<div class="ad-alert ad-alert--error" role="alert">{form.chatError}</div>{/if}
            <form method="POST" action="?/chat" class="pp-form" use:enhance>
              <label>
                <span>{$t('Your message')}</span>
                <textarea class="ad-textarea" name="body" rows="3" maxlength="2000" required placeholder={$t(partner ? 'Write a message…' : 'Hello, is this home still available?')}></textarea>
              </label>
              <button type="submit" class="ad-btn">{$t('Start chat')}</button>
            </form>
          {:else}
            <p class="pp-side-sub">{$t('Sign in to chat with the seller.')}</p>
            <a class="ad-btn pp-owner" href={loginHref($page.url)}>{$t('Sign in to chat')}</a>
          {/if}
        {/if}

        {#if data.online && !data.ownState}
          <div class="pp-divider"></div>

          <h3>{$t('Schedule a viewing')}</h3>
          <p class="pp-side-sub">
            {$t(
              property.ownerId
                ? 'Ask for a viewing. The seller and HomeNet receive your details.'
                : 'Ask for a viewing. Your details go to HomeNet and the advisor.'
            )}
          </p>

          {#if form?.sent}
            <div class="ad-alert ad-alert--success" role="status">
              {$t('Your request is sent. You get an answer by email or phone.')}
            </div>
          {:else}
            {#if form?.error}
              <div class="ad-alert ad-alert--error" role="alert">{form.error}</div>
            {/if}
            <form method="POST" action="?/inquire" class="pp-form" use:enhance>
              <label>
                <span>{$t('Full name')}</span>
                <input class="ad-input" name="name" required maxlength="80" autocomplete="name" bind:value={inquiry.name} placeholder={$t('Your name')} />
              </label>
              <label>
                <span>{$t('Email address')}</span>
                <input class="ad-input" type="email" dir="ltr" name="email" required maxlength="160" autocomplete="email" bind:value={inquiry.email} placeholder="you@example.com" />
              </label>
              <label>
                <span>{$t('Phone number')}</span>
                <input class="ad-input" type="tel" name="phone" dir="ltr" maxlength="40" autocomplete="tel" bind:value={inquiry.phone} placeholder="+971 50 000 0000" />
              </label>
              <label>
                <span>{$t('Preferred date')}</span>
                <input class="ad-input" type="date" name="preferredDate" bind:value={inquiry.preferredDate} />
              </label>
              <label>
                <span>{$t('Message')}</span>
                <textarea
                  class="ad-textarea"
                  name="message"
                  rows="3"
                  maxlength="2000"
                  placeholder={$t('Ask about availability, floor plans, or financing…')}
                  bind:value={inquiry.message}
                ></textarea>
              </label>
              <button type="submit" class="pp-submit-btn">{$t('Plan a viewing')}</button>
            </form>
          {/if}
        {/if}

        {#if !data.ownState}
          <div class="pp-report"><Report about="home" id={property.id} /></div>
        {/if}
      </div>
    </aside>
  </div>

  <!-- Similar Properties Nearby -->
  {#if data.similar.length > 0}
    <section class="pp-similar" use:reveal>
      <h2>{$t('Similar properties on HomeNet')}</h2>
      <div class="pp-sim-grid">
        {#each data.similar as s (s.id)}
          <a href={$href(`/properties/${s.slug}`)} class="pp-sim-card">
            <img src={s.images[0] || '/homenet/art/villa-palm.svg'} alt={s.title} loading="lazy" />
            <div class="pp-sim-body">
              {#if s.example}<span class="pp-sim-example">{$t('Example')}</span>{/if}
              <strong class="pp-sim-title">{s.title}</strong>
              <span class="pp-sim-loc">{placeName(s, $lang)}</span>
              <span class="pp-sim-price">{formatPrice(s, $lang)}</span>
            </div>
          </a>
        {/each}
      </div>
    </section>
  {/if}
</div>

<!-- Lightbox Gallery Modal -->
<svelte:window on:keydown={(e) => e.key === 'Escape' && (lightboxIndex = null)} />

{#if lightboxIndex !== null}
  <div
    class="pp-lightbox"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    on:click={() => (lightboxIndex = null)}
    on:keydown={(e) => e.key === 'Escape' && (lightboxIndex = null)}
  >
    <div class="pp-lightbox-inner" role="presentation" on:click|stopPropagation on:keydown|stopPropagation>
      <button type="button" class="pp-lb-close" aria-label={$t('Close photos')} on:click={() => (lightboxIndex = null)}>×</button>
      <img src={gallery[lightboxIndex]} alt={$t('{title} photo {n}', { title: property.title, n: lightboxIndex + 1 })} />
      {#if gallery.length > 1}
        <div class="pp-lb-nav">
          <button
            type="button"
            on:click={() => (lightboxIndex = ((lightboxIndex ?? 0) - 1 + gallery.length) % gallery.length)}
          >{$t('‹ Prev')}</button>
          <span>{(lightboxIndex ?? 0) + 1} / {gallery.length}</span>
          <button
            type="button"
            on:click={() => (lightboxIndex = ((lightboxIndex ?? 0) + 1) % gallery.length)}
          >{$t('Next ›')}</button>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .pp-page {
    padding-top: 1.25rem;
    padding-bottom: 3.5rem;
  }

  .pp-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }

  .pp-crumbs {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
    font-size: 0.84rem;
    color: var(--ad-muted);
  }

  .pp-crumbs a {
    color: var(--hn-action);
  }

  .pp-crumbs a:hover {
    text-decoration: underline;
  }

  .pp-top-actions {
    display: flex;
    gap: 0.5rem;
  }

  .pp-icon-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.45rem 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--ad-card-line);
    background: #ffffff;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--ad-ink);
    cursor: pointer;
  }

  .pp-icon-btn:hover {
    background: var(--ad-fill);
  }

  .pp-icon-btn.saved {
    color: #e11d48;
    border-color: #fecdd3;
    background: #fff1f2;
  }

  /* 5-Photo Mosaic Gallery */
  .pp-mosaic {
    display: grid;
    grid-template-columns: 1.65fr 1fr;
    gap: 8px;
    border-radius: 16px;
    overflow: hidden;
    margin-bottom: 2rem;
    height: 440px;
  }

  .pp-mosaic.single {
    grid-template-columns: 1fr;
  }

  .pp-mosaic-main,
  .pp-mosaic-tile {
    position: relative;
    height: 100%;
    min-height: 0;
    border: none;
    padding: 0;
    background: var(--ad-fill);
    cursor: pointer;
    overflow: hidden;
  }

  .pp-mosaic-main img,
  .pp-mosaic-tile img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 240ms ease;
  }

  .pp-mosaic-main:hover img,
  .pp-mosaic-tile:hover img {
    transform: scale(1.02);
  }

  .pp-mosaic-side {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    grid-template-rows: repeat(2, 1fr);
    gap: 8px;
    height: 100%;
    min-height: 0;
  }

  .pp-mosaic-side--1 {
    grid-template-columns: 1fr;
    grid-template-rows: 1fr;
  }

  .pp-mosaic-side--2 {
    grid-template-columns: 1fr;
    grid-template-rows: repeat(2, 1fr);
  }

  .pp-mosaic-side--3 .pp-mosaic-tile:first-child {
    grid-column: span 2;
  }

  .pp-photo-count {
    position: absolute;
    z-index: 2;
    bottom: 14px;
    inset-inline-start: 14px;
    padding: 0.42rem 0.9rem;
    border-radius: 8px;
    background: rgba(18, 20, 23, 0.86);
    color: #ffffff;
    font-size: 0.82rem;
    font-weight: 600;
  }

  /* 2-Column Layout */
  .pp-grid {
    display: grid;
    grid-template-columns: 1.7fr 1fr;
    gap: 2.25rem;
    align-items: start;
  }

  .pp-badges {
    display: flex;
    gap: 0.45rem;
    margin-bottom: 0.6rem;
    flex-wrap: wrap;
  }

  .pp-badge {
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    background: var(--ad-fill);
    color: var(--ad-ink);
    font-size: 0.76rem;
    font-weight: 600;
    text-transform: capitalize;
  }

  .pp-badge--amber {
    background: var(--hn-soft);
    color: #8a5300;
  }

  .pp-header h1 {
    font-size: clamp(1.65rem, 3vw, 2.25rem);
    line-height: 1.15;
  }

  .pp-address {
    margin: 0.35rem 0 0;
    font-size: 0.96rem;
    color: var(--ad-muted);
  }

  .pp-key-specs {
    margin-top: 1.1rem;
    display: flex;
    gap: 1.25rem;
    flex-wrap: wrap;
    padding: 0.95rem 1.15rem;
    background: var(--ad-band);
    border-radius: 12px;
  }

  .pp-spec-pill {
    display: flex;
    align-items: baseline;
    gap: 0.35rem;
    font-variant-numeric: tabular-nums;
  }

  .pp-spec-pill strong {
    font-family: var(--font-display);
    font-size: 1.05rem;
    color: var(--ad-ink);
  }

  .pp-spec-pill span {
    font-size: 0.84rem;
    color: var(--ad-muted);
  }

  .pp-price-row {
    margin-top: 1.25rem;
    padding-bottom: 1.5rem;
    border-bottom: 1px solid var(--ad-line);
    display: flex;
    align-items: baseline;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .pp-price {
    font-family: var(--font-display);
    font-size: clamp(1.6rem, 2.8vw, 2.05rem);
    font-weight: 600;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .pp-price-note {
    font-size: 0.9rem;
    color: var(--ad-muted);
  }

  .pp-calc-link {
    margin-inline-start: auto;
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--hn-action);
  }

  .pp-calc-link:hover {
    text-decoration: underline;
  }

  .pp-section {
    padding: 1.75rem 0;
    border-bottom: 1px solid var(--ad-line);
  }

  .pp-section h2 {
    font-size: 1.35rem;
    margin-bottom: 0.9rem;
  }

  .pp-desc {
    margin: 0;
    line-height: 1.7;
    color: var(--ad-text);
    white-space: pre-line;
  }

  .pp-spec-group {
    margin-top: 1.35rem;
  }

  .pp-spec-group:first-of-type {
    margin-top: 0;
  }

  .pp-spec-group h3 {
    font-size: 1rem;
    margin-bottom: 0.55rem;
    color: var(--ad-ink);
  }

  /* Characteristics Dashed Table */
  .pp-table {
    margin: 0;
  }

  .pp-table > div {
    display: grid;
    grid-template-columns: 1fr 1.3fr;
    gap: 1rem;
    padding: 0.7rem 0;
    border-bottom: 1px dashed var(--ad-line);
  }

  .pp-table dt {
    font-size: 0.9rem;
    color: var(--ad-muted);
  }

  .pp-table dd {
    margin: 0;
    font-size: 0.92rem;
    font-weight: 500;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .pp-amenities {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

  .pp-amenity-chip {
    padding: 0.4rem 0.85rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-size: 0.84rem;
    color: var(--ad-ink);
  }

  /* Sticky Sidebar */
  .pp-sidebar {
    position: sticky;
    top: 84px;
  }

  .pp-side-card {
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 16px;
    padding: 1.35rem;
    box-shadow: var(--shadow-md);
  }

  .pp-agent-head {
    display: flex;
    align-items: center;
    gap: 0.85rem;
  }

  .pp-agent-head img {
    width: 54px;
    height: 54px;
    border-radius: 999px;
    object-fit: cover;
  }

  .pp-agent-name {
    display: block;
    font-family: var(--font-display);
    font-size: 1.02rem;
    font-weight: 600;
    color: var(--hn-action);
  }

  .pp-agent-name:hover {
    text-decoration: underline;
  }

  .pp-agent-agency {
    display: block;
    font-size: 0.82rem;
    color: var(--ad-muted);
  }

  .pp-agent-btns {
    margin-top: 0.95rem;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
    gap: 0.5rem;
  }

  .pp-phone-btn,
  .pp-outline-btn {
    padding: 0.55rem 0.75rem;
    border-radius: 10px;
    border: 1px solid var(--hn-action);
    background: #ffffff;
    color: var(--hn-action);
    font-size: 0.82rem;
    font-weight: 600;
    text-align: center;
    cursor: pointer;
  }

  .pp-phone-btn:hover,
  .pp-outline-btn:hover {
    background: #f0f8fd;
  }

  .pp-divider {
    height: 1px;
    background: var(--ad-line);
    margin: 1.15rem 0;
  }

  .pp-side-card h3 {
    font-size: 1.1rem;
  }

  .pp-side-sub {
    margin: 0.3rem 0 1rem;
    font-size: 0.84rem;
    color: var(--ad-muted);
  }

  .pp-form {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .pp-form label {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--ad-muted);
  }

  .pp-owner {
    width: 100%;
    margin-top: 0.75rem;
  }

  .pp-submit-btn {
    margin-top: 0.35rem;
    width: 100%;
    padding: 0.75rem 1rem;
    border: none;
    border-radius: 10px;
    background: var(--hn-panel);
    color: var(--hn-panel-ink);
    font-size: 0.94rem;
    font-weight: 700;
    cursor: pointer;
    transition: background 140ms ease;
  }

  .pp-submit-btn:hover {
    background: color-mix(in srgb, var(--hn-panel) 90%, black);
  }

  /* Similar Properties */
  .pp-similar {
    margin-top: 3rem;
  }

  .pp-similar h2 {
    font-size: 1.35rem;
    margin-bottom: 1.1rem;
  }

  .pp-sim-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.25rem;
  }

  .pp-sim-card {
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: var(--shadow-md);
  }

  .pp-sim-card img {
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
  }

  .pp-sim-body {
    padding: 0.95rem 1.05rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .pp-sim-title {
    color: var(--hn-action);
    font-size: 0.95rem;
  }

  .pp-sim-loc {
    font-size: 0.82rem;
    color: var(--ad-muted);
  }

  .pp-sim-price {
    font-family: var(--font-display);
    font-weight: 600;
    font-size: 1rem;
    color: var(--ad-ink);
  }

  /* Lightbox */
  .pp-lightbox {
    position: fixed;
    inset: 0;
    z-index: 90;
    background: rgba(18, 20, 23, 0.9);
    display: grid;
    place-items: center;
    padding: 1.5rem;
  }

  .pp-lightbox-inner {
    position: relative;
    max-width: 960px;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
  }

  .pp-lightbox-inner img {
    max-height: 78vh;
    border-radius: 12px;
    object-fit: contain;
  }

  .pp-lb-close {
    position: absolute;
    top: -12px;
    inset-inline-end: -12px;
    width: 38px;
    height: 38px;
    border: none;
    border-radius: 999px;
    background: #ffffff;
    color: #121417;
    font-size: 1.4rem;
    cursor: pointer;
  }

  .pp-lb-nav {
    display: flex;
    align-items: center;
    gap: 1rem;
    color: #ffffff;
  }

  .pp-lb-nav button {
    border: none;
    padding: 0.45rem 1rem;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.16);
    color: #ffffff;
    font-weight: 600;
    cursor: pointer;
  }

  @media (max-width: 900px) {
    .pp-mosaic,
    .pp-grid,
    .pp-sim-grid {
      grid-template-columns: 1fr;
    }

    .pp-mosaic-side {
      display: none;
    }

    .pp-sidebar {
      position: static;
    }
  }

  .pp-sim-example {
    align-self: flex-start;
    padding: 0.15rem 0.5rem;
    border-radius: 999px;
    background: #ffe3ae;
    color: #14213a;
    font-size: 0.7rem;
    font-weight: 600;
  }

  .pp-notice {
    margin: 0 0 1rem;
    background: #fff1d6;
    color: #14213a;
    line-height: 1.55;
  }

  .pp-notice p {
    margin: 0.3rem 0 0;
  }

  .pp-notice .pp-reason {
    padding-inline-start: 0.8rem;
    border-inline-start: 3px solid var(--hn-panel);
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .pp-permit {
    display: flex;
    align-items: center;
    gap: 1.1rem;
  }

  .pp-permit p {
    margin: 0;
  }

  .pp-permit .pp-source {
    margin-top: 0.35rem;
  }

  .pp-qr {
    flex: none;
    width: 132px;
    border: 1px solid var(--ad-line);
    border-radius: 10px;
    overflow: hidden;
  }

  .pp-report {
    margin-top: 1.1rem;
    text-align: center;
  }

  .pp-source {
    margin: 0.75rem 0 0;
    font-size: 0.82rem;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .pp-source a {
    color: var(--hn-action);
    text-decoration: underline;
  }

  .pp-table small {
    font-weight: 400;
    color: var(--ad-muted);
    margin-inline-start: 0.4rem;
  }
</style>
