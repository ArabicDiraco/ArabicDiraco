<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import AudioCard from '$components/audio/AudioCard.svelte';
  import ContinueListening from '$components/audio/ContinueListening.svelte';
  import { count } from '$lib/listen';

  export let data;

  $: filtered = !!data.genre || !!data.query;
  // Without a choice every kind has its own shelf.
  $: shelves = filtered
    ? [{ name: '', tracks: data.tracks }]
    : [...new Set(data.tracks.map((t) => t.genre ?? ''))].map((name) => ({ name, tracks: data.tracks.filter((t) => (t.genre ?? '') === name) }));

  function href(change: { genre?: string; page?: number }): string {
    const q = new URLSearchParams();
    const genre = 'genre' in change ? change.genre : data.genre;
    if (genre) q.set('genre', genre);
    if (data.query) q.set('q', data.query);
    if (change.page && change.page > 1) q.set('page', String(change.page));
    return `/audio${q.size ? `?${q}` : ''}`;
  }
</script>

<SeoHead
  title="Free audiobooks and classical music — Arabic Diraco"
  description="Listen for free to books read aloud, in English and Arabic: The Prophet, Kalila wa Dimna, The Arabian Nights, Sherlock Holmes. And to Bach and Chopin."
/>

<div class="au-page">
  <header class="au-hero">
    <div>
      <h1 class="au-hero-big">Audiobooks and music</h1>
      <p class="lead">Books read aloud, in English and Arabic, and classical music. All of it is free, and this browser remembers where you stopped.</p>
    </div>
  </header>

  {#if !filtered && data.page === 1}<ContinueListening type="audio" most={3} />{/if}

  {#if data.genres.length > 1}
    <nav class="ad-chips" aria-label="Kinds of recordings">
      <a href={href({ genre: undefined })} class="ad-chip" class:active={!data.genre} aria-current={!data.genre ? 'true' : undefined} data-sveltekit-noscroll>Everything</a>
      {#each data.genres as g}
        <a href={href({ genre: g })} class="ad-chip" class:active={data.genre === g} aria-current={data.genre === g ? 'true' : undefined} data-sveltekit-noscroll>{g}</a>
      {/each}
    </nav>
  {/if}

  {#if data.query}<p class="found">{count(data.totalCount, 'recording')} for “{data.query}”. <a href="/audio">Show everything</a></p>{/if}

  {#if data.tracks.length}
    {#each shelves as shelf}
      <section class="shelf" aria-label={shelf.name || 'Recordings'}>
        {#if shelf.name}<h2 class="au-section-title">{shelf.name}</h2>{/if}
        <div class="cards">
          {#each shelf.tracks as t (t.id)}<AudioCard track={t} />{/each}
        </div>
      </section>
    {/each}

    {#if data.pages > 1}
      <nav class="pages" aria-label="More recordings">
        {#if data.page > 1}<a class="ad-btn ad-btn--outline ad-btn--auto" href={href({ page: data.page - 1 })}>Previous</a>{/if}
        <span>Page {data.page} of {data.pages}</span>
        {#if data.page < data.pages}<a class="ad-btn ad-btn--outline ad-btn--auto" href={href({ page: data.page + 1 })}>Next</a>{/if}
      </nav>
    {/if}

    <p class="about">
      The books are read by the volunteers of <a href="https://librivox.org" target="_blank" rel="noopener">LibriVox</a>, and the players of
      the music gave their recordings to everyone. The sound comes from the
      <a href="https://archive.org" target="_blank" rel="noopener">Internet Archive</a>. Do you like to read a book yourself?
      <a href="/books">Go to Books</a>.
    </p>
  {:else}
    <EmptyState
      sticker="oud"
      title={filtered ? 'Nothing like that' : 'Nothing to hear right now'}
      description={filtered ? 'Look through all the recordings, or try another word.' : 'Come back in a moment.'}
      actionLabel={filtered ? 'Everything' : 'Listen to the radio'}
      actionHref={filtered ? '/audio' : '/radio'}
    />
  {/if}
</div>

<style>
  .lead {
    max-width: 34rem;
    margin: 0.75rem 0 0;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .shelf {
    margin-top: 2.25rem;
  }

  .shelf .au-section-title {
    margin-bottom: 1.25rem;
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: 2rem 1.5rem;
  }

  .found {
    margin: 1.5rem 0 0;
    color: var(--ad-muted);
  }

  .found a,
  .about a {
    font-weight: 600;
    color: var(--ad-palm);
  }

  .about {
    max-width: 42rem;
    margin: 3rem 0 0;
    font-size: 0.875rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .pages {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    margin-top: 2.5rem;
    color: var(--ad-muted);
  }

  @media (max-width: 640px) {
    .cards {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1.5rem 1rem;
    }
  }
</style>
