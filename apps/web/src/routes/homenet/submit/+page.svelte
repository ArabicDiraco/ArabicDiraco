<script lang="ts">
  import MessageForm from '$components/common/MessageForm.svelte';
  import SeoHead from '$components/common/SeoHead.svelte';

  export let data;
  export let form;
</script>

<SeoHead title="Sell or rent out your home | HomeNet" description="Tell HomeNet about your home in Dubai to sell it or rent it out." />

<div class="hn-submit-page">
  <a class="hn-back" href="/homenet">← Back to HomeNet</a>
  <h1>Sell or rent out your home</h1>

  {#if !data.own}
    <p class="hn-sub">
      Tell us about your home. We read it and write back to you about putting it on HomeNet.
      {#if data.askLogin}Do you have an account? <a href="/login?redirectTo=%2Fhomenet%2Fsubmit">Log in</a> to add the home yourself.{/if}
    </p>
    <MessageForm
      action="?/offer"
      topic="homenet-offer"
      {form}
      messageLabel="About the home"
      placeholder="For example: high floor, sea view, free from March"
      messageRequired={false}
      submitLabel="Send"
      let:values
    >
      <div class="hn-form-grid">
        <label class="ad-field">
          <span>I want to</span>
          <select class="ad-input" name="wish" value={values.wish ?? 'Sell'}>
            <option>Sell</option>
            <option>Rent out</option>
          </select>
        </label>
        <label class="ad-field">
          <span>Type</span>
          <select class="ad-input" name="type" value={values.type ?? 'Apartment'}>
            {#each ['Apartment', 'Villa or house', 'Office or shop', 'Land'] as type}<option>{type}</option>{/each}
          </select>
        </label>
        <label class="ad-field">
          <span>Area</span>
          <input class="ad-input" name="area" list="dubai-areas" maxlength="100" required value={values.area ?? ''} />
          <datalist id="dubai-areas">{#each data.areas as name}<option value={name}></option>{/each}</datalist>
        </label>
        <label class="ad-field">
          <span>Bedrooms</span>
          <select class="ad-input" name="bedrooms" value={values.bedrooms ?? '1'}>
            {#each ['None', 'Studio', '1', '2', '3', '4 or more'] as beds}<option>{beds}</option>{/each}
          </select>
        </label>
        <label class="ad-field">
          <span>Size in sq ft</span>
          <input class="ad-input" name="size" inputmode="numeric" maxlength="20" value={values.size ?? ''} />
        </label>
        <label class="ad-field">
          <span>Price you ask, in AED</span>
          <input class="ad-input" name="price" inputmode="numeric" maxlength="40" value={values.price ?? ''} />
        </label>
      </div>
    </MessageForm>
    <p class="hn-sub">
      A home may only be advertised in Dubai with the permission of the owner and a permit of the Dubai Land Department, so have the
      title deed ready.
    </p>
  {:else}
    <p class="hn-sub">
      You are logged in as <strong>{data.user?.displayName}</strong>. The home is on HomeNet as soon as you send this form.
    </p>

    {#if form?.error}
      <div class="ad-alert ad-alert--error" role="alert">{form.error}</div>
    {/if}

    <form method="POST" action="?/create" class="ad-card hn-submit-form">
      <div class="hn-form-grid">
        <label class="span-2">
          <span>Listing title</span>
          <input class="ad-input" name="title" required placeholder="e.g. Palm Jumeirah Signature Waterfront Villa" />
        </label>
        <label>
          <span>Purpose</span>
          <select class="ad-input" name="purpose">
            <option value="buy">For sale</option>
            <option value="rent">For rent</option>
          </select>
        </label>
        <label>
          <span>Category</span>
          <select class="ad-input" name="category">
            <option value="villa">Villa</option>
            <option value="apartment">Apartment</option>
            <option value="house">House</option>
            <option value="office">Office</option>
            <option value="plot">Plot</option>
          </select>
        </label>
        <label>
          <span>Price (AED)</span>
          <input class="ad-input" type="number" name="price" min="1" required placeholder="4500000" />
        </label>
        <label>
          <span>Emirate / City</span>
          <input class="ad-input" name="city" value="Dubai" readonly />
        </label>
        <label>
          <span>Dubai district</span>
          <input class="ad-input" name="neighborhood" placeholder="Palm Jumeirah" />
        </label>
        <label>
          <span>Street / Address</span>
          <input class="ad-input" name="address" placeholder="Frond N, Crescent West" />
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
          <input class="ad-input" type="number" name="areaSqft" min="0" value="2800" />
        </label>
        <label>
          <span>Advisor</span>
          <select class="ad-input" name="agentId">
            <option value="">Assign automatically</option>
            {#each data.agents as a}
              <option value={a.id}>{a.name} ({a.city})</option>
            {/each}
          </select>
        </label>
        <label class="span-2">
          <span>Cover photo URL (optional)</span>
          <input class="ad-input" name="image" placeholder="/homenet/images/house.jpg" />
        </label>
        <label class="span-2">
          <span>Amenities (comma-separated)</span>
          <input class="ad-input" name="amenities" placeholder="Private Pool, Sea View, Smart Home, Concierge" />
        </label>
        <label class="span-2">
          <span>Description</span>
          <textarea class="ad-input" name="description" rows="4" placeholder="Describe architecture, finishes, views, and district…"></textarea>
        </label>
      </div>

      <div class="hn-form-actions">
        <button type="submit" class="ad-btn">Publish listing</button>
        <a href="/homenet" class="ad-btn ad-btn--outline">Cancel</a>
      </div>
    </form>
  {/if}
</div>

<style>
  .hn-submit-page {
    padding-top: 2rem;
    padding-bottom: 3rem;
    max-width: 820px;
    margin: 0 auto;
  }

  .hn-back {
    display: inline-block;
    font-size: 0.88rem;
    color: var(--ad-muted);
    margin-bottom: 1rem;
    text-decoration: none;
  }

  .hn-submit-page h1 {
    margin: 0.35rem 0 0;
    font-size: clamp(1.8rem, 3.2vw, 2.35rem);
  }

  .hn-sub {
    margin: 0.55rem 0 1.5rem;
    color: var(--ad-muted);
  }

  .hn-submit-form {
    padding: 1.75rem;
  }

  .hn-form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .hn-form-grid label {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: 0.82rem;
    font-weight: 500;
    color: var(--ad-muted);
  }

  .span-2 {
    grid-column: span 2;
  }

  .hn-form-actions {
    margin-top: 1.5rem;
    display: flex;
    gap: 0.75rem;
  }

  @media (max-width: 640px) {
    .hn-form-grid {
      grid-template-columns: 1fr;
    }

    .span-2 {
      grid-column: span 1;
    }
  }
</style>
