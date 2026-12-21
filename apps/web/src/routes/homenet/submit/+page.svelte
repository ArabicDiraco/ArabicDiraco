<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';

  export let data;
  export let form;

  const PRESET_PHOTOS = [
    { label: 'Luxury Villa', url: '/homenet/images/house.jpg' },
    { label: 'Modern House', url: '/homenet/images/house1.jpg' },
    { label: 'Contemporary Villa', url: '/homenet/images/house6.jpg' },
    { label: 'City Apartment', url: '/homenet/images/apartement.jpg' },
    { label: 'Executive Office', url: '/homenet/images/office1.jpg' },
    { label: 'Interior Living', url: '/homenet/images/decor.jpg' }
  ];

  let selectedPhoto = PRESET_PHOTOS[0].url;
</script>

<SeoHead title="List a Property — HomeNet — Arabic Diraco" description="Publish a new real estate listing on HomeNet." />

<div class="au-page hns">
  <a class="ad-back" href="/homenet">← HomeNet</a>

  <header class="au-hero">
    <div>
      <p class="au-hero-small">HomeNet Real Estate</p>
      <h1 class="au-hero-big">List a property</h1>
    </div>
  </header>

  {#if form?.error}
    <div class="ad-alert ad-alert--error" role="alert">{form.error}</div>
  {/if}

  <form method="POST" action="?/create" class="hns-form">
    <div class="hns-grid">
      <label class="span-2">
        <span>Property title *</span>
        <input class="ad-input" name="title" required placeholder="e.g. Marina View 3-Bedroom Residence" />
      </label>

      <label>
        <span>Listing type</span>
        <select class="ad-input" name="purpose">
          <option value="buy">For Sale</option>
          <option value="rent">For Rent (monthly)</option>
        </select>
      </label>

      <label>
        <span>Category</span>
        <select class="ad-input" name="category">
          <option value="villa">Villa</option>
          <option value="house">House</option>
          <option value="apartment">Apartment</option>
          <option value="office">Office</option>
          <option value="plot">Plot</option>
        </select>
      </label>

      <label>
        <span>Price (USD) *</span>
        <input class="ad-input" type="number" name="price" min="1" step="any" required placeholder="1250000" />
      </label>

      <label>
        <span>City *</span>
        <input class="ad-input" name="city" required placeholder="Dubai" />
      </label>

      <label>
        <span>Neighborhood</span>
        <input class="ad-input" name="neighborhood" placeholder="Palm Jumeirah" />
      </label>

      <label>
        <span>Street address</span>
        <input class="ad-input" name="address" placeholder="Frond N, Dubai" />
      </label>

      <label>
        <span>Bedrooms</span>
        <input class="ad-input" type="number" name="bedrooms" min="0" value="3" />
      </label>

      <label>
        <span>Bathrooms</span>
        <input class="ad-input" type="number" name="bathrooms" min="0" value="3" />
      </label>

      <label>
        <span>Area (sq ft)</span>
        <input class="ad-input" type="number" name="areaSqft" min="0" value="2400" />
      </label>

      <label>
        <span>Assigned advisor</span>
        <select class="ad-input" name="agentId">
          {#each data.agents as a}
            <option value={a.id}>{a.name} ({a.city})</option>
          {/each}
        </select>
      </label>

      <label class="span-2">
        <span>Cover photo</span>
        <input class="ad-input" name="image" bind:value={selectedPhoto} placeholder="/homenet/images/house1.jpg" />
        <div class="hns-photos">
          {#each PRESET_PHOTOS as ph}
            <button type="button" class:on={selectedPhoto === ph.url} on:click={() => (selectedPhoto = ph.url)}>
              <img src={ph.url} alt={ph.label} />
              <span>{ph.label}</span>
            </button>
          {/each}
        </div>
      </label>

      <label class="span-2">
        <span>Amenities (comma separated)</span>
        <input class="ad-input" name="amenities" placeholder="Pool, Smart Home, Parking, Sea View" />
      </label>

      <label class="span-2">
        <span>Description</span>
        <textarea class="ad-input hns-ta" name="description" rows="4" placeholder="Describe the architecture, finishes, location and highlights…"></textarea>
      </label>
    </div>

    <div class="hns-actions">
      <a class="ad-btn ad-btn--outline ad-btn--auto" href="/homenet">Cancel</a>
      <button type="submit" class="ad-btn ad-btn--auto">Publish listing</button>
    </div>
  </form>
</div>

<style>
  .hns-form {
    margin-top: 1.5rem;
    max-width: 52rem;
    padding: 1.5rem;
    border-radius: var(--radius-xl, 18px);
    background: #fff;
    border: 1px solid var(--ad-line);
  }

  .hns-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .hns-grid label {
    display: grid;
    gap: 0.35rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .span-2 {
    grid-column: 1 / -1;
  }

  .hns-ta {
    height: auto;
    padding: 0.7rem 0.9rem;
    resize: vertical;
  }

  .hns-photos {
    margin-top: 0.5rem;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .hns-photos button {
    padding: 0.25rem;
    border: 2px solid transparent;
    border-radius: var(--radius-md, 10px);
    background: var(--ad-band);
    cursor: pointer;
    display: grid;
    gap: 0.25rem;
    font: inherit;
    font-size: 0.7rem;
    color: var(--ad-muted);
  }

  .hns-photos button.on {
    border-color: var(--ad-ink);
    color: var(--ad-ink);
    font-weight: 700;
  }

  .hns-photos img {
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border-radius: 6px;
  }

  .hns-actions {
    margin-top: 1.5rem;
    display: flex;
    justify-content: flex-end;
    gap: 0.75rem;
  }

  @media (max-width: 640px) {
    .hns-grid {
      grid-template-columns: 1fr;
    }

    .hns-photos {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
