<script lang="ts">
  import type { SiteEntry } from '@w1/sdk';
  import Icon from './Icon.svelte';
  import { entryHref, entryIcon, formatDate, isExternal } from '$lib/content';

  export let entries: SiteEntry[];
  /** cards | rows | list | people | news */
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
          href={href ?? undefined}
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
              <p class="ad-meta">{[entry.kicker, formatDate(entry.publishedAtUtc)].filter(Boolean).join(' · ')}</p>
            {:else if entry.kicker}
              <p class="ad-kicker">{entry.kicker}</p>
            {/if}
            <h3>{entry.title}</h3>
            {#if entry.summary}<p>{entry.summary}</p>{/if}
          </div>
          {#if href}<span class="ad-row-arrow" aria-hidden="true">{isExternal(href) ? 'Visit' : 'Read more'}</span>{/if}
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
        href={href ?? undefined}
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
        {#if href}<span class="ad-card-more">{isExternal(href) ? 'Visit website' : 'Learn more'}</span>{/if}
      </svelte:element>
    {/each}
  </div>
{/if}

<style>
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
