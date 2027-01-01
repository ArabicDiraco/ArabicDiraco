<script lang="ts">
  import ArtRibbonCanvas from '$lib/components/ArtRibbonCanvas.svelte';
  import CountryFinder from '$lib/components/CountryFinder.svelte';
  import { media, t } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;

  let query = '';
  let searchFocused = false;
  let searchPulseCount = 0;
</script>

<svelte:head>
  <title>{$t('Countries where Telebey works')}</title>
  <meta name="description" content={$t('Search for your country and see the plans that work there.')} />
</svelte:head>

<section class="page-head countries-hero">
  <div class="countries-hero-bg" aria-hidden="true">
    <ArtRibbonCanvas focused={searchFocused} pulseCount={searchPulseCount} />
  </div>
  <div class="countries-hero-wash" aria-hidden="true"></div>
  <div class="tb-container head-split countries-hero-content">
    <div class="countries-hero-card">
      <h1>{$t('Where are you going?')}</h1>
      <label class="field">{$t('Country')}
        <input
          class="input countries-search-input"
          type="search"
          bind:value={query}
          on:focus={() => (searchFocused = true)}
          on:blur={() => (searchFocused = false)}
          on:input={() => (searchPulseCount += 1)}
          placeholder={$t('Try Oman')}
          autocomplete="off"
        />
      </label>
    </div>
    <img src={$media('countries.head', '/stickers/yalla.svg')} alt="" width="270" height="270" />
  </div>
</section>

<section class="section">
  <div class="tb-container">
    <CountryFinder countries={data.countries} bind:query search={false} />
  </div>
</section>

<style>
  .countries-hero {
    position: relative;
    overflow: hidden;
    background: #faf5ee;
    min-height: clamp(340px, 40vw, 460px);
    display: flex;
    align-items: center;
  }
  .countries-hero-bg {
    position: absolute;
    inset: 0;
    z-index: 0;
    width: 100%;
    height: 100%;
  }
  .countries-hero-wash {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    background: radial-gradient(
      ellipse 54% 72% at 24% 52%,
      rgba(250, 245, 238, 0.92) 0%,
      rgba(250, 245, 238, 0.68) 54%,
      rgba(250, 245, 238, 0) 100%
    );
  }
  :global([dir='rtl']) .countries-hero-wash {
    background: radial-gradient(
      ellipse 54% 72% at 76% 52%,
      rgba(250, 245, 238, 0.92) 0%,
      rgba(250, 245, 238, 0.68) 54%,
      rgba(250, 245, 238, 0) 100%
    );
  }
  .countries-hero-content {
    position: relative;
    z-index: 2;
  }
  .countries-hero-card h1 {
    color: var(--ink);
  }
  .countries-search-input {
    border-color: rgba(16, 32, 58, 0.28);
    box-shadow: 0 12px 30px -16px rgba(16, 32, 58, 0.24);
  }
  .page-head .field { max-width: 26rem; margin-top: 1.75rem; }
</style>
