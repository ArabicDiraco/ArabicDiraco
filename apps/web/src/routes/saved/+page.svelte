<script lang="ts">
  import { onMount } from 'svelte';
  import { enhance } from '$app/forms';
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import { itemHref } from '$lib/home/sectionPresentation';
  import type { ContentType } from '@arabicdiraco/sdk';
  import { deviceSaves, toggleSave } from '$lib/stores/deviceSaves';

  export let data;

  const typeOptions = [
    { label: 'All', value: '' },
    { label: 'Stories', value: 'Article' },
    { label: 'Podcasts', value: 'Podcast' },
    { label: 'Episodes', value: 'PodcastEpisode' },
    { label: 'Audiobooks and music', value: 'AudioTrack' },
    { label: 'Radio', value: 'RadioStation' },
    { label: 'Books', value: 'Book' }
  ];
  const typeName: Record<string, string> = {
    Article: 'Story',
    Podcast: 'Podcast',
    PodcastEpisode: 'Episode',
    AudioTrack: 'Recording',
    RadioStation: 'Radio station',
    Book: 'Book'
  };

  interface Entry {
    id: string;
    type: string;
    title: string;
    author?: string;
    href: string;
  }

  let ready = false;
  onMount(() => (ready = true));

  // A member's saves come from the account; without an account they are in this browser.
  $: entries = data.onDevice
    ? $deviceSaves
        .filter((s) => s.kind === 'content' && (!data.selectedType || s.type === data.selectedType))
        .map((s): Entry => ({ id: s.id, type: s.type ?? 'Article', title: s.title, author: s.author, href: s.href ?? itemHref({ type: s.type ?? 'Article', id: s.id }) }))
    : data.savedItems.map((s): Entry => ({
        id: s.id,
        type: s.contentType,
        title: s.title ?? '',
        author: s.author,
        href: itemHref({ type: s.contentType, id: s.slug || s.contentId })
      }));
  // In this browser we know which kinds there are; empty ones need no button.
  $: here = new Set($deviceSaves.filter((s) => s.kind === 'content').map((s) => s.type ?? 'Article'));
  $: options = data.onDevice ? typeOptions.filter((o) => !o.value || o.value === data.selectedType || here.has(o.value as ContentType)) : typeOptions;
  $: coins = $deviceSaves.filter((s) => s.kind === 'crypto' || s.kind === 'stock').length;
  $: homes = $deviceSaves.filter((s) => s.kind === 'home').length;
</script>

<SeoHead title="Saved — Arabic Diraco" description="The stories, shows, stations and books you saved." noIndex={true} />

<div class="au-page">
  <header class="head">
    <h1 class="au-hero-big">Saved</h1>
    <p>
      {#if data.onDevice}
        What you save stays in this browser. You don't need an account.
        {#if data.canLogIn}<a href="/login?redirectTo=/saved" data-sveltekit-reload>Log in</a> to have it on all your devices.{/if}
      {:else}
        Stories, episodes and books you kept for later.
      {/if}
    </p>
  </header>

  {#if options.length > 2}
  <nav class="ad-chips" aria-label="Show">
    {#each options as opt}
      {@const active = (data.selectedType ?? '') === opt.value}
      <a href="/saved{opt.value ? `?type=${opt.value}` : ''}" class="ad-chip" class:active aria-current={active ? 'true' : undefined} data-sveltekit-noscroll>{opt.label}</a>
    {/each}
  </nav>
  {/if}

  {#if data.onDevice && !ready}
    <p class="muted" role="status">Loading what you saved…</p>
    <noscript><p class="muted">What you save is kept in your browser, so this page needs JavaScript.</p></noscript>
  {:else if entries.length}
    <ul class="list">
      {#each entries as item (item.type + item.id)}
        <li>
          <div class="text">
            <h2 dir="auto"><a href={item.href}>{item.title}</a></h2>
            <p>{typeName[item.type] ?? item.type}{#if item.author}&nbsp;· <bdi>{item.author}</bdi>{/if}</p>
          </div>
          {#if data.onDevice}
            <button type="button" class="remove" aria-label="Remove {item.title}" on:click={() => toggleSave({ kind: 'content', id: item.id, title: item.title })}>Remove</button>
          {:else}
            <form action="?/remove" method="POST" use:enhance>
              <input type="hidden" name="id" value={item.id} />
              <button class="remove" aria-label="Remove {item.title}">Remove</button>
            </form>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <EmptyState
      sticker="saved"
      title={data.selectedType ? 'Nothing of this kind yet' : 'Nothing saved yet'}
      description="Tap Save on a story, an episode or a book to find it back here."
      actionLabel="Read the news"
      actionHref="/news"
    />
  {/if}

  <section class="more" aria-labelledby="more-h">
    <h2 class="au-section-title" id="more-h">Also yours</h2>
    <ul>
      <li>
        <a href="/markets/watchlist"><strong>Watchlist</strong><span>{data.onDevice && ready ? (coins ? `${coins} ${coins === 1 ? 'coin or stock' : 'coins and stocks'}` : 'Coins and stocks you follow') : 'Coins and stocks you follow'}</span></a>
      </li>
      <li>
        <a href="/homenet/wishlist"><strong>Homes</strong><span>{data.onDevice && ready && homes ? `${homes} saved on HomeNet` : 'Homes you saved on HomeNet'}</span></a>
      </li>
      <li>
        <a href="/invest/account"><strong>Practice account</strong><span>Your practice money and orders</span></a>
      </li>
    </ul>
  </section>
</div>

<style>
  .head p {
    max-width: 36rem;
    margin: 0.75rem 0 1.5rem;
    line-height: 1.6;
    color: var(--ad-text);
  }

  .head a {
    font-weight: 600;
    color: var(--ad-palm);
  }

  .muted {
    margin: 2rem 0;
    color: var(--ad-muted);
  }

  .list {
    margin: 1.5rem 0 0;
    padding: 0;
    list-style: none;
  }

  .list li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem 0;
    border-top: 1px dashed var(--ad-line);
  }

  .text {
    min-width: 0;
  }

  .text h2 {
    margin: 0;
    font-size: 1.0625rem;
    line-height: 1.35;
    text-align: left;
    overflow-wrap: anywhere;
  }

  .text a {
    color: var(--ad-navy);
    text-decoration: none;
  }

  .text a:hover {
    text-decoration: underline;
  }

  .text p {
    margin: 0.25rem 0 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .remove {
    flex: none;
    min-height: 2.25rem;
    padding: 0 0.9rem;
    border: 0;
    border-radius: 999px;
    background: var(--ad-fill);
    color: var(--ad-navy);
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    cursor: pointer;
  }

  .remove:hover {
    background: var(--ad-fill-hover);
  }

  .more {
    margin-top: 3rem;
  }

  .more ul {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
    margin: 1rem 0 0;
    padding: 0;
    list-style: none;
  }

  .more a {
    display: grid;
    gap: 0.2rem;
    height: 100%;
    padding: 1.1rem 1.25rem;
    border-radius: 16px;
    background: var(--ad-fill);
    color: var(--ad-navy);
    text-decoration: none;
  }

  .more a:hover {
    background: var(--ad-fill-hover);
  }

  .more span {
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  @media (max-width: 720px) {
    .more ul {
      grid-template-columns: minmax(0, 1fr);
      gap: 0.75rem;
    }
  }
</style>
