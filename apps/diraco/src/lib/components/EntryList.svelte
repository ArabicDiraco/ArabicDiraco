<script lang="ts">
  import { lang, link, t } from '$lib/i18n';
  import type { SiteEntry } from '@w1/sdk';
  import Icon from './Icon.svelte';
  import { entryHref, entryIcon, formatDate, isExternal } from '$lib/content';

  export let entries: SiteEntry[];
  /** cards | rows | list | people | news | showcase */
  export let layout = 'cards';
</script>

{#if layout === 'rows' || layout === 'news'}
  <ul class="ad-rows">
    {#each entries as entry (entry.id)}
      {@const href = entryHref(entry)}
      <li>
        <svelte:element
          this={href ? 'a' : 'div'}
          class="ad-row"
          href={$link(href) ?? undefined}
          rel={isExternal(href) ? 'noopener' : undefined}
          target={isExternal(href) ? '_blank' : undefined}
        >
          {#if layout === 'news' && entry.imageUrl}
            <img class="row-thumb" src={entry.imageUrl} alt="" loading="lazy" />
          {:else if layout !== 'news'}
            <span class="ad-icon">
              {#if entry.imageUrl}<img src={entry.imageUrl} alt="" class="icon-img" />{:else}<Icon name={entryIcon(entry)} />{/if}
            </span>
          {/if}
          <div class="ad-row-body">
            {#if layout === 'news'}
              <p class="ad-meta">{[entry.kicker, formatDate(entry.publishedAtUtc, $lang)].filter(Boolean).join(' · ')}</p>
            {:else if entry.kicker}
              <p class="ad-kicker">{entry.kicker}</p>
            {/if}
            <h3>{entry.title}</h3>
            {#if entry.summary}<p>{entry.summary}</p>{/if}
          </div>
          {#if href}<span class="ad-row-arrow" aria-hidden="true">{isExternal(href) ? $t('visit') : $t('readMore')}</span>{/if}
        </svelte:element>
      </li>
    {/each}
  </ul>
{:else if layout === 'list'}
  <ul class="plain-list">
    {#each entries as entry (entry.id)}
      <li>
        <span class="ad-icon"><Icon name={entryIcon(entry)} /></span>
        <div>
          <h3>{entry.title}</h3>
          {#if entry.summary}<p>{entry.summary}</p>{/if}
        </div>
      </li>
    {/each}
  </ul>
{:else if layout === 'showcase'}
  <div class="showcase">
    {#each entries as entry, i (entry.id)}
      {@const href = entryHref(entry)}
      <svelte:element
        this={href ? 'a' : 'article'}
        class="tile tile--{i % 3}"
        href={$link(href) ?? undefined}
        rel={isExternal(href) ? 'noopener' : undefined}
        target={isExternal(href) ? '_blank' : undefined}
      >
        <div class="tile-text">
          {#if entry.kicker}<p class="tile-kicker">{entry.kicker}</p>{/if}
          <h3 class="tile-title">{entry.title}</h3>
        </div>
        <div class="tile-art" class:photo={!!entry.imageUrl}>
          {#if entry.imageUrl}
            <img src={entry.imageUrl} alt="" loading="lazy" />
          {:else}
            <span class="tile-icon"><Icon name={entryIcon(entry)} /></span>
          {/if}
        </div>
      </svelte:element>
    {/each}
  </div>
{:else if layout === 'people'}
  <div class="ad-cards">
    {#each entries as entry (entry.id)}
      <article class="ad-card person">
        <div class="portrait">
          {#if entry.imageUrl}<img src={entry.imageUrl} alt="" loading="lazy" />{:else}<Icon name="user" />{/if}
        </div>
        <h3>{entry.title}</h3>
        {#if entry.kicker}<p class="role">{entry.kicker}</p>{/if}
        {#if entry.summary}<p>{entry.summary}</p>{/if}
      </article>
    {/each}
  </div>
{:else}
  <div class="ad-cards" class:ad-cards--3={entries.length === 3}>
    {#each entries as entry (entry.id)}
      {@const href = entryHref(entry)}
      <svelte:element
        this={href ? 'a' : 'article'}
        class="ad-card"
        href={$link(href) ?? undefined}
        rel={isExternal(href) ? 'noopener' : undefined}
        target={isExternal(href) ? '_blank' : undefined}
      >
        {#if entry.imageUrl}
          <div class="ad-card-media"><img src={entry.imageUrl} alt="" loading="lazy" /></div>
        {:else}
          <span class="ad-icon"><Icon name={entryIcon(entry)} /></span>
        {/if}
        {#if entry.kicker}<p class="ad-kicker card-kicker">{entry.kicker}</p>{/if}
        <h3>{entry.title}</h3>
        {#if entry.summary}<p>{entry.summary}</p>{/if}
        {#if href}<span class="ad-card-more">{isExternal(href) ? $t('visitWebsite') : $t('learnMore')}</span>{/if}
      </svelte:element>
    {/each}
  </div>
{/if}

<style>
  /* Showcase: large coloured tiles, title at the top and artwork at the bottom */
  .showcase {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.25rem;
  }

  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 22rem;
    border-radius: 14px;
    overflow: hidden;
    text-decoration: none;
    color: #fff;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  a.tile:hover {
    transform: translateY(-3px);
    box-shadow: 0 12px 28px rgba(14, 42, 63, 0.16);
  }

  .tile--0 {
    background: var(--ad-palm);
  }

  .tile--1 {
    background: var(--ad-peach);
    color: var(--ad-navy);
  }

  .tile--2 {
    background: var(--ad-navy);
  }

  .tile-text {
    padding: 1.5rem 1.5rem 0;
  }

  .tile-kicker {
    margin: 0 0 0.5rem;
    font-size: 0.8125rem;
    font-weight: 600;
    opacity: 0.85;
  }

  .tile-title {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.5rem, 2.4vw, 2rem);
    font-weight: 700;
    line-height: 1.15;
    color: inherit;
  }

  .tile-art {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding: 1.5rem;
  }

  .tile-art.photo {
    padding: 0;
    height: 12rem;
  }

  .tile-art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .tile-icon {
    display: grid;
    place-items: center;
    width: 7rem;
    height: 7rem;
    border-radius: 24px;
    background: rgba(255, 255, 255, 0.92);
    color: var(--ad-palm);
    box-shadow: 0 10px 24px rgba(14, 42, 63, 0.18);
  }

  .tile-icon :global(svg) {
    width: 3.25rem;
    height: 3.25rem;
  }

  /* Phones: one sideways-scrolling row of tiles */
  @media (max-width: 760px) {
    .showcase {
      display: flex;
      gap: 0.875rem;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      margin: 0 -1.25rem;
      padding: 0 1.25rem 0.5rem;
      scrollbar-width: none;
    }

    .showcase::-webkit-scrollbar {
      display: none;
    }

    .tile {
      flex: 0 0 78%;
      min-height: 20rem;
      scroll-snap-align: start;
    }
  }

  .card-kicker {
    margin: 0.5rem 0 0;
  }

  .row-thumb {
    width: 7.5rem;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border-radius: 8px;
    flex-shrink: 0;
  }

  .icon-img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    border-radius: 8px;
  }

  .plain-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 1rem 1.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .plain-list li {
    display: flex;
    gap: 0.875rem;
    align-items: flex-start;
  }

  .plain-list h3 {
    font-size: 1rem;
  }

  .plain-list p {
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .portrait {
    width: 4.5rem;
    height: 4.5rem;
    border-radius: 50%;
    overflow: hidden;
    background: var(--ad-icon-bg);
    color: var(--ad-palm);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 0.5rem;
  }

  .portrait img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .portrait :global(svg) {
    width: 1.75rem;
    height: 1.75rem;
  }

  .role {
    color: var(--ad-palm) !important;
    font-weight: 500;
    margin-top: -0.25rem !important;
  }

  @media (max-width: 640px) {
    .row-thumb {
      width: 5.5rem;
    }

    .ad-row-arrow {
      display: none;
    }
  }
</style>
