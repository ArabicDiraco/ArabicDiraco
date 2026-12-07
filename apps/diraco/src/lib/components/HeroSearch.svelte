<script lang="ts">
  import { link, t } from '$lib/i18n';
  import { goto } from '$app/navigation';
  import type { SiteEntry } from '@w1/sdk';
  import { entryHref } from '$lib/content';
  import { searchAreas } from '$lib/search';

  /** Business areas for the "Find a business" tab. The tab is left out when there are none. */
  export let businesses: SiteEntry[] = [];

  let tab: 'search' | 'business' = 'search';
  let business = '';

  $: businessLinks = businesses
    .map((b) => ({ title: b.title, href: entryHref(b) }))
    .filter((b): b is { title: string; href: string } => !!b.href);

  function openBusiness(event: SubmitEvent) {
    if (!business) return;
    event.preventDefault();
    goto($link(business) ?? business);
  }
</script>

<div class="hero-search">
  <div class="tabs" role="tablist" aria-label={$t('search')}>
    <button type="button" role="tab" id="tab-search" aria-controls="panel-search" aria-selected={tab === 'search'} class:active={tab === 'search'} on:click={() => (tab = 'search')}>
      {$t('searchSite')}
    </button>
    {#if businessLinks.length}
      <button type="button" role="tab" id="tab-business" aria-controls="panel-business" aria-selected={tab === 'business'} class:active={tab === 'business'} on:click={() => (tab = 'business')}>
        {$t('findBusiness')}
      </button>
    {/if}
  </div>

  <div class="panel" role="tabpanel" id={tab === 'search' ? 'panel-search' : 'panel-business'} aria-labelledby={tab === 'search' ? 'tab-search' : 'tab-business'}>
    {#if tab === 'search'}
      <form method="GET" action={$link('/search')} role="search">
        <label class="visually-hidden" for="hero-q">{$t('searchPrompt')}</label>
        <input id="hero-q" name="q" type="search" placeholder={$t('searchPrompt')} autocomplete="off" required />
        <label class="visually-hidden" for="hero-in">{$t('searchWhere')}</label>
        <select id="hero-in" name="in">
          <option value="">{$t('searchEverywhere')}</option>
          {#each Object.entries(searchAreas) as [value, area]}
            <option {value}>{$t(area.label)}</option>
          {/each}
        </select>
        <button type="submit">{$t('search')}</button>
      </form>
    {:else}
      <form method="GET" action={$link('/businesses')} on:submit={openBusiness}>
        <label class="visually-hidden" for="hero-business">{$t('business')}</label>
        <select id="hero-business" bind:value={business} class="wide">
          <option value="">{$t('chooseBusiness')}</option>
          {#each businessLinks as b}
            <option value={b.href}>{b.title}</option>
          {/each}
        </select>
        <button type="submit">{$t('go')}</button>
      </form>
    {/if}
  </div>
</div>

<style>
  .hero-search {
    max-width: 36rem;
    margin-top: 2rem;
  }

  .tabs {
    display: flex;
    gap: 0.375rem;
  }

  .tabs button {
    padding: 0.625rem 1.125rem;
    border: 1px solid var(--ad-palm);
    border-bottom: 0;
    border-radius: 10px 10px 0 0;
    background: #fff;
    color: var(--ad-palm);
    font: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
  }

  .tabs button.active {
    background: var(--ad-palm);
    color: #fff;
  }

  .panel {
    padding: 0.875rem;
    border-radius: 0 12px 12px 12px;
    background: var(--ad-palm);
    box-shadow: 0 10px 28px rgba(14, 42, 63, 0.16);
  }

  form {
    display: flex;
    gap: 0.625rem;
  }

  input,
  select {
    min-width: 0;
    height: 3rem;
    padding: 0 0.875rem;
    border: 0;
    border-radius: 8px;
    background: #fff;
    color: var(--ad-text);
    font: inherit;
    font-size: 0.9375rem;
  }

  input {
    flex: 1.4 1 0;
  }

  select {
    flex: 1 1 0;
  }

  select.wide {
    flex: 1 1 auto;
  }

  form button {
    flex: 0 0 auto;
    height: 3rem;
    padding: 0 1.5rem;
    border: 0;
    border-radius: 8px;
    background: var(--ad-navy);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  form button:hover {
    background: #08202f;
  }

  input:focus-visible,
  select:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--ad-peach);
    outline-offset: 2px;
  }

  @media (max-width: 760px) {
    .hero-search {
      max-width: none;
    }

    form {
      flex-direction: column;
    }

    input,
    select,
    form button {
      flex: none;
      width: 100%;
    }
  }
</style>
