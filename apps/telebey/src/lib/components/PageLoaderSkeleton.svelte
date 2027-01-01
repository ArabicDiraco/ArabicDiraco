<script lang="ts">
  import { fade } from 'svelte/transition';
  import { t } from '$lib/i18n';
</script>

<div
  class="sk-overlay"
  role="progressbar"
  aria-busy="true"
  aria-label={$t('Loading')}
  in:fade={{ duration: 140 }}
  out:fade={{ duration: 180 }}
>
  <div class="sk-inner">
    <!-- Row 1: Wide search/header bar + right square action block -->
    <div class="sk-row-top">
      <div class="sk-shimmer sk-search"></div>
      <div class="sk-shimmer sk-action"></div>
    </div>

    <!-- Row 2: 5 rounded square story/category tiles -->
    <div class="sk-tiles">
      <div class="sk-shimmer sk-tile"></div>
      <div class="sk-shimmer sk-tile"></div>
      <div class="sk-shimmer sk-tile"></div>
      <div class="sk-shimmer sk-tile"></div>
      <div class="sk-shimmer sk-tile"></div>
    </div>

    <!-- Subtle chevron spacer -->
    <div class="sk-caret" aria-hidden="true"></div>

    <!-- Row 3: Thin section bar + wide carousel banner with peeking sides -->
    <div class="sk-shimmer sk-pill-wide"></div>
    <div class="sk-carousel">
      <div class="sk-shimmer sk-banner-peek sk-banner-peek--start"></div>
      <div class="sk-shimmer sk-banner-main"></div>
      <div class="sk-shimmer sk-banner-peek sk-banner-peek--end"></div>
    </div>

    <!-- Row 4: Section label bar + staggered 2-column (4-column desktop) masonry cards -->
    <div class="sk-shimmer sk-pill-short"></div>
    <div class="sk-masonry">
      <div class="sk-col">
        <div class="sk-shimmer sk-card sk-card--md"></div>
        <div class="sk-shimmer sk-card sk-card--sm"></div>
      </div>
      <div class="sk-col">
        <div class="sk-shimmer sk-card sk-card--lg"></div>
        <div class="sk-shimmer sk-card sk-card--xs"></div>
      </div>
      <div class="sk-col sk-col--desk">
        <div class="sk-shimmer sk-card sk-card--md"></div>
        <div class="sk-shimmer sk-card sk-card--sm"></div>
      </div>
      <div class="sk-col sk-col--desk">
        <div class="sk-shimmer sk-card sk-card--lg"></div>
        <div class="sk-shimmer sk-card sk-card--xs"></div>
      </div>
    </div>
  </div>
</div>

<style>
  .sk-overlay {
    position: absolute;
    inset: 0;
    z-index: 35;
    background: #f8f9fb;
    overflow: hidden;
    padding-top: 1.15rem;
    padding-bottom: 3rem;
  }

  .sk-inner {
    width: 100%;
    max-width: 1120px;
    margin-inline: auto;
    padding-inline: 1rem;
  }

  @media (min-width: 768px) {
    .sk-inner {
      padding-inline: 1.75rem;
    }
  }

  .sk-shimmer {
    position: relative;
    overflow: hidden;
    background: #eaedf1;
    background-image: linear-gradient(
      90deg,
      #eaedf1 0%,
      #f4f6f9 36%,
      #fbfcfd 50%,
      #f4f6f9 64%,
      #eaedf1 100%
    );
    background-size: 220% 100%;
    animation: skWave 1.45s ease-in-out infinite;
  }

  @keyframes skWave {
    0% {
      background-position: 100% 0;
    }
    100% {
      background-position: -100% 0;
    }
  }

  /* Row 1 */
  .sk-row-top {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .sk-search {
    flex: 1;
    height: 3.1rem;
    border-radius: 10px;
  }

  .sk-action {
    width: 3.1rem;
    height: 3.1rem;
    flex-shrink: 0;
    border-radius: 10px;
  }

  /* Row 2 */
  .sk-tiles {
    margin-top: 1.1rem;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.65rem;
  }

  @media (min-width: 768px) {
    .sk-tiles {
      gap: 1rem;
      max-width: 680px;
    }
  }

  .sk-tile {
    aspect-ratio: 1 / 1.08;
    border-radius: 10px;
  }

  .sk-caret {
    width: 10px;
    height: 10px;
    margin: 1.15rem auto 0.9rem;
    border-right: 2px solid #e4e7ec;
    border-bottom: 2px solid #e4e7ec;
    transform: rotate(45deg);
    opacity: 0.7;
  }

  /* Row 3 */
  .sk-pill-wide {
    width: 100%;
    height: 0.72rem;
    border-radius: 999px;
    margin-bottom: 0.9rem;
  }

  .sk-carousel {
    position: relative;
    margin-inline: -1rem;
    display: grid;
    grid-template-columns: 1.1rem minmax(0, 1fr) 1.1rem;
    gap: 0.6rem;
    align-items: stretch;
  }

  @media (min-width: 768px) {
    .sk-carousel {
      margin-inline: 0;
      grid-template-columns: 2.25rem minmax(0, 1fr) 2.25rem;
      gap: 0.9rem;
    }
  }

  .sk-banner-main {
    height: clamp(10.5rem, 26vw, 16rem);
    border-radius: 12px;
  }

  .sk-banner-peek {
    height: clamp(10.5rem, 26vw, 16rem);
  }

  .sk-banner-peek--start {
    border-radius: 0 12px 12px 0;
  }

  .sk-banner-peek--end {
    border-radius: 12px 0 0 12px;
  }

  :global([dir='rtl']) .sk-banner-peek--start {
    border-radius: 12px 0 0 12px;
  }

  :global([dir='rtl']) .sk-banner-peek--end {
    border-radius: 0 12px 12px 0;
  }

  /* Row 4 */
  .sk-pill-short {
    width: min(54%, 15rem);
    height: 0.72rem;
    border-radius: 999px;
    margin-top: 2.1rem;
    margin-bottom: 1.15rem;
  }

  .sk-masonry {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem;
    align-items: start;
  }

  .sk-col {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .sk-col--desk {
    display: none;
  }

  @media (min-width: 900px) {
    .sk-masonry {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 1.1rem;
    }
    .sk-col {
      gap: 1.1rem;
    }
    .sk-col--desk {
      display: flex;
    }
  }

  .sk-card {
    border-radius: 12px;
    width: 100%;
  }

  .sk-card--md {
    height: 11.5rem;
  }

  .sk-card--lg {
    height: 14.5rem;
  }

  .sk-card--sm {
    height: 9rem;
  }

  .sk-card--xs {
    height: 6.5rem;
  }

  @media (prefers-reduced-motion: reduce) {
    .sk-shimmer {
      animation: none;
      background-image: none;
    }
  }
</style>
