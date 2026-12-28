<script lang="ts">
  import { page } from '$app/stores';
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import PlayRow from '$components/audio/PlayRow.svelte';
  import Waveform from '$components/audio/Waveform.svelte';
  import { stationHref, stationTrack, type SiteStation } from '$lib/listen';
  import { matches } from '$lib/search/types';
  import { playbackController, playerStore } from '$lib/stores/player';

  export let data;

  const HOME = 'United Arab Emirates';

  $: stations = data.stations as SiteStation[];
  $: q = ($page.url.searchParams.get('q') ?? '').trim();
  $: genre = $page.url.searchParams.get('genre') ?? '';
  $: near = $page.url.searchParams.get('from') === 'uae';

  $: genres = [...new Set(stations.map((s) => s.genre).filter(Boolean))] as string[];
  $: fromHere = stations.filter((s) => s.country === HOME);
  $: filtered = !!q || !!genre || near;
  $: shown = stations.filter(
    (s) => (!genre || s.genre === genre) && (!near || s.country === HOME) && (!q || matches(q, `${s.name} ${s.genre ?? ''} ${s.country ?? ''} ${s.language ?? ''} ${s.description ?? ''}`))
  );

  /** Without a choice: first the stations from here, then the others by what they play. */
  $: groups = filtered
    ? [{ name: '', list: shown }]
    : [{ name: 'From the Emirates', list: fromHere }, ...genres.map((name) => ({ name, list: stations.filter((s) => s.genre === name && s.country !== HOME) })), { name: 'More stations', list: stations.filter((s) => !s.genre && s.country !== HOME) }].filter((g) => g.list.length);

  $: playingId = $playerStore.currentTrack?.type === 'radio' ? $playerStore.currentTrack.id : '';
  $: featured = filtered ? undefined : (stations.find((s) => s.id === playingId) ?? stations[0]);
  $: on = $playerStore.isPlaying && !!featured && playingId === featured.id;

  function tuneIn(s: SiteStation) {
    if (playingId === s.id) playbackController.togglePlay();
    else playbackController.playTrack(stationTrack(s), [stationTrack(s)]);
  }

  /** What the heading above it doesn't say already. */
  const details = (s: SiteStation, heading: string) => [
    s.listenerCount ? `${s.listenerCount.toLocaleString('en-US')} listening` : '',
    s.currentProgram || (heading !== s.genre && s.genre),
    s.country !== HOME && s.country,
    s.language
  ];
</script>

<SeoHead
  title="Live radio from the Arab world — Arabic Diraco"
  description="Listen live to radio from Dubai, Sharjah, Beirut, Amman, Cairo and Paris: news, Arabic music, the Quran and Bollywood. Free, without an account."
/>

<div class="au-page">
  <header class="au-hero">
    <div>
      <h1 class="au-hero-big">Live radio</h1>
      <p class="lead">Stations from the Emirates and the rest of the Arab world. It goes on playing while you look at other pages.</p>
    </div>
  </header>

  {#if featured}
    <section class="onair" aria-label={on ? 'You are listening to' : 'On air now'}>
      <div class="onair-art"><CoverArt title={featured.name} image={featured.logoUrl} round size={480} /></div>
      <div class="onair-main">
        <p class="onair-kicker"><span class="live"><span class="dot"></span>LIVE</span><span>{on ? 'You are listening to' : 'On air now'}</span></p>
        <h2 class="onair-name"><a href={stationHref(featured)}>{featured.name}</a></h2>
        <p class="onair-text">{featured.nowPlayingTrack || featured.currentProgram || featured.description || ''}</p>
        <div class="onair-play">
          <button type="button" class="au-round" on:click={() => tuneIn(featured)} aria-label={on ? 'Pause' : `Play ${featured.name}`}>
            {#if on}
              <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="3.8" height="14" rx="1" /><rect x="13.7" y="5" width="3.8" height="14" rx="1" /></svg>
            {:else}
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
            {/if}
          </button>
          <div class="onair-wave"><Waveform seed={featured.id} animated={on} bars={48} /></div>
        </div>
      </div>
    </section>
  {/if}

  {#if stations.length}
    <nav class="ad-chips" aria-label="Kinds of stations">
      <a href="/radio" class="ad-chip" class:active={!filtered} aria-current={!filtered ? 'true' : undefined} data-sveltekit-noscroll>All stations</a>
      {#if fromHere.length}<a href="/radio?from=uae" class="ad-chip" class:active={near} aria-current={near ? 'true' : undefined} data-sveltekit-noscroll>From the Emirates</a>{/if}
      {#each genres as g}
        <a href="/radio?genre={encodeURIComponent(g)}" class="ad-chip" class:active={genre === g} aria-current={genre === g ? 'true' : undefined} data-sveltekit-noscroll>{g}</a>
      {/each}
    </nav>
  {/if}

  {#if q}<p class="found">{shown.length} {shown.length === 1 ? 'station' : 'stations'} for “{q}”. <a href="/radio">Show all stations</a></p>{/if}

  {#if shown.length}
    {#each groups as group}
      <section class="group" aria-label={group.name || 'Stations'}>
        {#if group.name}<h2 class="au-section-title">{group.name}</h2>{/if}
        <ul class="au-list">
          {#each group.list as s (s.id)}
            <PlayRow title={s.name} href={stationHref(s)} image={s.logoUrl} details={details(s, group.name || genre)} track={stationTrack(s)} />
          {/each}
        </ul>
      </section>
    {/each}

    <p class="about">
      Every station is made by its own people, and the sound comes straight from them. Which ones are on air we ask
      <a href="https://www.radio-browser.info" target="_blank" rel="noopener">Radio Browser</a>, an open list of stations that volunteers
      keep. <a href="/support#write">Tell us</a> which station you miss.
    </p>
  {:else}
    <EmptyState
      sticker="radio"
      title={filtered ? 'No station like that' : 'No stations right now'}
      description={filtered ? 'Look through all the stations, or try another word.' : 'Come back in a moment.'}
      actionLabel={filtered ? 'All stations' : 'Listen to a podcast'}
      actionHref={filtered ? '/radio' : '/podcasts'}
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

  .onair {
    display: grid;
    grid-template-columns: 13rem minmax(0, 1fr);
    gap: 2.5rem;
    align-items: center;
    margin-bottom: 2rem;
    padding: 1.75rem 2.25rem;
    border-radius: 1rem;
    background: var(--ad-band);
  }

  .onair-kicker {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin: 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .live {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.25rem 0.5rem;
    border-radius: 0.375rem;
    background: var(--ad-error);
    color: #ffffff;
    font-size: 0.75rem;
    font-weight: 800;
    letter-spacing: 0.06em;
  }

  .dot {
    width: 0.4375rem;
    height: 0.4375rem;
    border-radius: 50%;
    background: #ffffff;
  }

  .onair-name {
    margin: 0.75rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.625rem, 3vw, 2.25rem);
    font-weight: 800;
    color: var(--ad-navy);
  }

  .onair-name a {
    color: inherit;
    text-decoration: none;
  }

  .onair-name a:hover {
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 5px;
  }

  .onair-text {
    margin: 0.375rem 0 0;
    font-size: 1.0625rem;
    color: var(--ad-text);
  }

  .onair-play {
    display: flex;
    align-items: center;
    gap: 1.25rem;
    margin-top: 1.5rem;
  }

  .onair-wave {
    flex: 1;
    min-width: 0;
  }

  .group {
    margin-top: 2.25rem;
  }

  .group .au-section-title {
    margin-bottom: 1rem;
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

  @media (max-width: 640px) {
    .onair {
      grid-template-columns: minmax(0, 1fr);
      gap: 1.25rem;
      padding: 1.5rem 1.25rem;
      margin-inline: -1.25rem;
      border-radius: 0;
    }

    .onair-art {
      width: 8rem;
    }
  }
</style>
