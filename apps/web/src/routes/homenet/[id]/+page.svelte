<script lang="ts">
  import { enhance } from '$app/forms';
  import SeoHead from '$components/common/SeoHead.svelte';

  export let data;
  export let form;

  $: p = data.property;
  let activeImg = 0;
  let isFav = data.isFavorite;
  let submitting = false;

  $: if (p.id) activeImg = 0;

  function fmtPrice(): string {
    const num = p.price.toLocaleString('en-US', { style: 'currency', currency: p.currency || 'USD', maximumFractionDigits: 0 });
    if (p.pricePeriod === 'month') return `${num} / month`;
    if (p.pricePeriod === 'year') return `${num} / year`;
    return num;
  }

  async function toggleFavorite() {
    if (!data.user) {
      window.location.href = `/login?redirectTo=${encodeURIComponent(`/homenet/${p.slug}`)}`;
      return;
    }
    const prev = isFav;
    isFav = !isFav;
    try {
      const res = await fetch('/api/homenet/favorites', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ propertyId: p.id })
      });
      if (!res.ok) throw new Error();
    } catch {
      isFav = prev;
    }
  }
</script>

<SeoHead title="{p.title} — HomeNet — Arabic Diraco" description={p.description || `${p.title} in ${p.city}`} image={p.images[0]} />

<div class="au-page hnd">
  <a class="ad-back" href="/homenet">← HomeNet</a>

  <header class="hnd-head">
    <div>
      <p class="hnd-kicker">
        <span class="hnd-pill">{p.purpose === 'rent' ? 'For Rent' : 'For Sale'}</span>
        <span class="hnd-cat">{p.category}</span>
        <span>·</span>
        <span>{p.neighborhood ? `${p.neighborhood}, ` : ''}{p.city}</span>
      </p>
      <h1 class="hnd-title">{p.title}</h1>
      {#if p.address}<p class="hnd-addr">{p.address}</p>{/if}
    </div>
    <div class="hnd-head-right">
      <div class="hnd-price">{fmtPrice()}</div>
      <button type="button" class="ad-btn ad-btn--outline hnd-save" class:on={isFav} on:click={toggleFavorite}>
        {isFav ? '♥ Saved' : '♡ Save property'}
      </button>
    </div>
  </header>

  <div class="hnd-layout">
    <div class="hnd-main">
      <!-- Gallery -->
      <div class="hnd-gallery">
        <div class="hnd-hero-img">
          <img src={p.images[activeImg] || p.images[0]} alt={p.title} />
        </div>
        {#if p.images.length > 1}
          <div class="hnd-thumbs">
            {#each p.images as img, idx}
              <button type="button" class:active={idx === activeImg} on:click={() => (activeImg = idx)}>
                <img src={img} alt="{p.title} photo {idx + 1}" />
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Specs -->
      <dl class="hnd-specs">
        {#if p.bedrooms > 0}
          <div><dt>Bedrooms</dt><dd>{p.bedrooms}</dd></div>
        {/if}
        <div><dt>Bathrooms</dt><dd>{p.bathrooms}</dd></div>
        <div><dt>Kitchens</dt><dd>{p.kitchens}</dd></div>
        <div><dt>Area</dt><dd>{p.areaSqft.toLocaleString()} sq ft</dd></div>
        {#if p.yearBuilt}
          <div><dt>Built</dt><dd>{p.yearBuilt}</dd></div>
        {/if}
      </dl>

      <!-- Description -->
      <section class="hnd-block">
        <h2>About this property</h2>
        <p class="hnd-desc">{p.description}</p>
      </section>

      <!-- Amenities -->
      {#if p.amenities.length > 0}
        <section class="hnd-block">
          <h2>Amenities &amp; features</h2>
          <ul class="hnd-amenities">
            {#each p.amenities as item}
              <li>{item}</li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>

    <!-- Right sidebar: Agent + Schedule viewing -->
    <aside class="hnd-aside">
      {#if p.agent}
        <div class="hnd-agent-card">
          <img src={p.agent.avatarUrl} alt={p.agent.name} />
          <div>
            <strong>{p.agent.name}</strong>
            <p>{p.agent.agency}</p>
            <p class="hnd-agent-phone">★ {p.agent.rating.toFixed(1)} · {p.agent.phone}</p>
          </div>
        </div>
      {/if}

      <div class="hnd-form-card">
        <h2>Schedule a viewing</h2>
        <p class="hnd-form-sub">Send a request directly to the listing advisor. Your inquiry is tracked in HomeNet Admin.</p>

        {#if form?.sent}
          <div class="ad-alert ad-alert--success" role="status">
            <strong>Request sent!</strong>
            <p>An advisor will reach out shortly to confirm your viewing.</p>
          </div>
        {:else}
          {#if form?.error}
            <div class="ad-alert ad-alert--error" role="alert">{form.error}</div>
          {/if}
          <form
            method="POST"
            action="?/inquire"
            class="hnd-form"
            use:enhance={() => {
              submitting = true;
              return async ({ update }) => {
                await update();
                submitting = false;
              };
            }}
          >
            <label>
              <span>Full name</span>
              <input class="ad-input" name="name" required value={form?.values?.name ?? data.user?.displayName ?? ''} placeholder="Your name" />
            </label>
            <label>
              <span>Email</span>
              <input class="ad-input" type="email" name="email" required value={form?.values?.email ?? data.user?.email ?? ''} placeholder="you@example.com" />
            </label>
            <label>
              <span>Phone</span>
              <input class="ad-input" type="tel" name="phone" value={form?.values?.phone ?? ''} placeholder="+971 50 000 0000" />
            </label>
            <label>
              <span>Preferred date (optional)</span>
              <input class="ad-input" type="date" name="preferredDate" value={form?.values?.preferredDate ?? ''} />
            </label>
            <label>
              <span>Message</span>
              <textarea class="ad-input hnd-ta" name="message" rows="3" placeholder="I would like to arrange a viewing…">{form?.values?.message ?? ''}</textarea>
            </label>
            <button type="submit" class="ad-btn" disabled={submitting}>
              {submitting ? 'Sending request…' : 'Request viewing'}
            </button>
          </form>
        {/if}
      </div>
    </aside>
  </div>

  {#if data.similar.length > 0}
    <section class="au-section">
      <div class="au-section-head">
        <h2 class="au-section-title">Similar properties</h2>
        <a class="au-see-all" href="/homenet">All listings</a>
      </div>
      <div class="hnd-sim">
        {#each data.similar as s (s.id)}
          <a class="hnd-sim-card" href="/homenet/{s.slug}">
            <img src={s.images[0]} alt={s.title} loading="lazy" />
            <div>
              <strong>{s.price.toLocaleString('en-US', { style: 'currency', currency: s.currency || 'USD', maximumFractionDigits: 0 })}{s.pricePeriod === 'month' ? '/mo' : ''}</strong>
              <span>{s.title}</span>
              <small>{s.neighborhood ? `${s.neighborhood}, ` : ''}{s.city}</small>
            </div>
          </a>
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .hnd-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1.5rem;
    flex-wrap: wrap;
    margin-top: 1rem;
  }

  .hnd-kicker {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.875rem;
    color: var(--ad-muted);
    font-weight: 600;
  }

  .hnd-pill {
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    background: var(--ad-ink);
    color: #fff;
    font-size: 0.75rem;
    font-weight: 700;
  }

  .hnd-cat {
    text-transform: capitalize;
  }

  .hnd-title {
    margin: 0.45rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.6rem, 3.2vw, 2.35rem);
    line-height: 1.12;
    color: var(--ad-ink);
  }

  .hnd-addr {
    margin: 0.35rem 0 0;
    color: var(--ad-muted);
  }

  .hnd-head-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.6rem;
  }

  .hnd-price {
    font-family: var(--ad-heading-font);
    font-size: clamp(1.5rem, 2.8vw, 2rem);
    font-weight: 800;
    color: var(--ad-ink);
  }

  .hnd-save.on {
    border-color: #dc2626;
    color: #dc2626;
  }

  .hnd-layout {
    margin-top: 1.75rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 22rem);
    gap: 2.25rem;
    align-items: start;
  }

  .hnd-hero-img {
    aspect-ratio: 16 / 10;
    border-radius: var(--radius-xl, 18px);
    overflow: hidden;
    background: var(--ad-band);
  }

  .hnd-hero-img img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .hnd-thumbs {
    margin-top: 0.75rem;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.65rem;
  }

  .hnd-thumbs button {
    padding: 0;
    border: 2px solid transparent;
    border-radius: var(--radius-md, 10px);
    overflow: hidden;
    aspect-ratio: 16 / 10;
    cursor: pointer;
    background: var(--ad-band);
  }

  .hnd-thumbs button.active {
    border-color: var(--ad-ink);
  }

  .hnd-thumbs img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .hnd-specs {
    margin: 1.5rem 0 0;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
    gap: 0.75rem;
  }

  .hnd-specs div {
    padding: 0.9rem 1rem;
    border-radius: var(--radius-lg, 14px);
    background: var(--ad-band);
  }

  .hnd-specs dt {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ad-muted);
  }

  .hnd-specs dd {
    margin: 0.25rem 0 0;
    font-size: 1.15rem;
    font-weight: 800;
    color: var(--ad-ink);
  }

  .hnd-block {
    margin-top: 1.75rem;
  }

  .hnd-block h2 {
    margin: 0 0 0.75rem;
    font-size: 1.15rem;
    color: var(--ad-ink);
  }

  .hnd-desc {
    margin: 0;
    font-size: 1rem;
    line-height: 1.7;
    color: #3f4852;
  }

  .hnd-amenities {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .hnd-amenities li {
    padding: 0.45rem 0.9rem;
    border-radius: 999px;
    background: var(--ad-band);
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .hnd-aside {
    position: sticky;
    top: 5.5rem;
    display: grid;
    gap: 1rem;
  }

  .hnd-agent-card {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 1rem 1.1rem;
    border-radius: var(--radius-xl, 18px);
    background: var(--ad-band);
  }

  .hnd-agent-card img {
    width: 3.25rem;
    height: 3.25rem;
    border-radius: 50%;
    object-fit: cover;
  }

  .hnd-agent-card p {
    margin: 0.15rem 0 0;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .hnd-agent-phone {
    color: var(--ad-ink) !important;
    font-weight: 600;
  }

  .hnd-form-card {
    padding: 1.35rem;
    border-radius: var(--radius-xl, 18px);
    background: #fff;
    border: 1px solid var(--ad-line);
    box-shadow: 0 12px 28px rgba(18, 20, 23, 0.06);
  }

  .hnd-form-card h2 {
    margin: 0;
    font-size: 1.1rem;
  }

  .hnd-form-sub {
    margin: 0.35rem 0 1rem;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .hnd-form {
    display: grid;
    gap: 0.75rem;
  }

  .hnd-form label {
    display: grid;
    gap: 0.3rem;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .hnd-ta {
    height: auto;
    padding: 0.65rem 0.85rem;
    resize: vertical;
  }

  .hnd-sim {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.15rem;
  }

  .hnd-sim-card {
    display: grid;
    gap: 0.6rem;
    text-decoration: none;
    color: var(--ad-ink);
  }

  .hnd-sim-card img {
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
    border-radius: var(--radius-lg, 14px);
  }

  .hnd-sim-card div {
    display: grid;
    gap: 0.15rem;
  }

  .hnd-sim-card span {
    font-weight: 700;
    font-size: 0.9375rem;
  }

  .hnd-sim-card small {
    color: var(--ad-muted);
    font-size: 0.8125rem;
  }

  @media (max-width: 960px) {
    .hnd-layout {
      grid-template-columns: 1fr;
    }

    .hnd-aside {
      position: static;
    }

    .hnd-sim {
      grid-template-columns: 1fr;
    }
  }
</style>
