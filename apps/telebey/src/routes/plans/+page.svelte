<script lang="ts">
  import { goto } from '$app/navigation';
  import type { TelebeyPlan } from '$lib/data/telebey';
  import { cart } from '$lib/stores/shop';
  import type { PageData } from './$types';

  export let data: PageData;

  function selectPlan(plan: TelebeyPlan) {
    cart.add({
      id: plan.id,
      productName: plan.name,
      variantName: `${plan.data} / month`,
      unitPrice: Math.round(plan.price * 100),
      image: '/assets/hero-phone.png'
    });
    goto('/cart');
  }
</script>

<svelte:head>
  <title>Mobile Plans | Telebey</title>
  <meta name="description" content="Three 5G mobile plans from Telebey with transparent monthly pricing and instant eSIM." />
</svelte:head>

<section class="plans-page">
  <div class="tb-container">
    <div class="plans-head">
      <span class="ad-kicker">5G Mobile Plans</span>
      <h1>Choose a Telebey mobile plan</h1>
      <p>
        Three 5G plans. The price you see is the monthly price. Bring your own phone, or add a device from the shop and
        pair the line with home internet.
      </p>
    </div>

    <div class="plans-grid">
      {#each data.plans as plan (plan.id)}
        <article class="ad-card plan-card" class:popular={plan.popular}>
          <div class="plan-top">
            <span class="plan-data-chip">{plan.data}</span>
            {#if plan.popular}
              <span class="popular-badge">Most Popular</span>
            {/if}
          </div>

          <h2>{plan.name}</h2>
          <p class="plan-desc">{plan.description}</p>

          <div class="plan-price">
            <strong>${plan.price}</strong>
            <span>/ month</span>
          </div>

          <ul class="plan-features">
            {#each plan.features as feature}
              <li>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>{feature}</span>
              </li>
            {/each}
          </ul>

          <button
            type="button"
            class="ad-btn plan-btn"
            class:ad-btn--outline={!plan.popular}
            on:click={() => selectPlan(plan)}
          >
            Select Plan
          </button>
        </article>
      {/each}
    </div>

    <div class="perks-banner">
      <div class="perk">
        <strong>150+ countries</strong>
        <span>Use your plan at home and while you travel</span>
      </div>
      <div class="perk">
        <strong>No lock-in</strong>
        <span>Change, pause, or stop a plan anytime</span>
      </div>
      <div class="perk">
        <strong>Instant eSIM</strong>
        <span>Activate directly on your phone in minutes</span>
      </div>
    </div>
  </div>
</section>

<style>
  .plans-page {
    padding: clamp(2.5rem, 5vw, 4rem) 0 clamp(3.5rem, 6vw, 5rem);
  }

  .plans-head {
    max-width: 40rem;
    margin-bottom: 2.5rem;
  }

  .plans-head h1 {
    margin-top: 0.5rem;
    font-size: clamp(2rem, 4vw, 2.85rem);
  }

  .plans-head p {
    margin: 0.9rem 0 0;
    font-size: 1.02rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .plans-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.25rem;
  }

  .plan-card {
    padding: 1.75rem;
    display: flex;
    flex-direction: column;
  }

  .plan-card.popular {
    border-color: var(--ad-ink);
  }

  .plan-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }

  .plan-data-chip {
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .popular-badge {
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    background: var(--ad-ink);
    color: #ffffff;
    font-size: 0.72rem;
    font-weight: 600;
  }

  .plan-card h2 {
    font-size: 1.35rem;
    margin-bottom: 0.4rem;
  }

  .plan-desc {
    margin: 0 0 1.25rem;
    color: var(--ad-muted);
    font-size: 0.9rem;
    line-height: 1.55;
    min-height: 2.8rem;
  }

  .plan-price {
    display: flex;
    align-items: baseline;
    gap: 0.3rem;
    padding-bottom: 1.25rem;
    margin-bottom: 1.25rem;
    border-bottom: 1px dashed var(--ad-line);
    font-variant-numeric: tabular-nums;
  }

  .plan-price strong {
    font-size: 2.4rem;
    line-height: 1;
    color: var(--ad-ink);
  }

  .plan-price span {
    font-size: 0.88rem;
    color: var(--ad-muted);
  }

  .plan-features {
    list-style: none;
    margin: 0 0 1.75rem;
    padding: 0;
    display: grid;
    gap: 0.7rem;
    flex: 1;
  }

  .plan-features li {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    font-size: 0.9rem;
    color: var(--ad-text);
  }

  .plan-features svg {
    margin-top: 2px;
    flex-shrink: 0;
    color: var(--ad-ink);
  }

  .plan-btn {
    width: 100%;
  }

  .perks-banner {
    margin-top: 2.25rem;
    padding: 1.75rem;
    border-radius: var(--radius-xl);
    background: var(--ad-band);
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.5rem;
  }

  .perk {
    display: grid;
    gap: 0.25rem;
  }

  .perk strong {
    font-family: var(--font-display);
    font-size: 1rem;
    color: var(--ad-ink);
  }

  .perk span {
    font-size: 0.88rem;
    color: var(--ad-muted);
  }

  @media (max-width: 900px) {
    .plans-grid,
    .perks-banner {
      grid-template-columns: 1fr;
    }
  }
</style>
