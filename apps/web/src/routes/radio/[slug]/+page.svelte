<script lang="ts">
  import { page } from '$app/stores';
  import { browser } from '$app/environment';
  import { onDestroy } from 'svelte';
  import SeoHead from '$components/common/SeoHead.svelte';
  import SaveButton from '$components/social/SaveButton.svelte';
  import ShareButton from '$components/social/ShareButton.svelte';
  import PlayerPanel from '$components/audio/PlayerPanel.svelte';
  import PlayRow from '$components/audio/PlayRow.svelte';
  import { stationHref, stationTrack } from '$lib/listen';

  export let data;

  $: station = data.station;

  // What our own stations play now comes in while the page is open; of the others only the station knows.
  let now: { station: string; title?: string; artist?: string; listeners?: number } = { station: '' };

  /** Follows one station; returns how to stop. */
  function follow(id: string): () => void {
    let stop = () => {};
    let gone = false;
    import('$lib/services/signalr')
      .then(({ createRadioHub }) => {
        if (gone) return;
        const hub = createRadioHub({
          onNowPlaying: (e) => (now = { ...(now.station === e.stationId ? now : {}), station: e.stationId, title: e.trackTitle, artist: e.artistName }),
          onListenerCount: (id, listeners) => (now = { ...(now.station === id ? now : {}), station: id, listeners })
        });
        hub?.joinStation(id);
        stop = () => {
          hub?.leaveStation(id);
          hub?.disconnect();
        };
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      stop();
    };
  }

  let unfollow = () => {};
  $: if (browser && data.apiUrl && !station.website) {
    unfollow();
    unfollow = follow(station.id);
  }
  onDestroy(() => unfollow());

  $: live = now.station === station.id ? now : null;
  $: playing = live?.title ? [live.artist, live.title].filter(Boolean).join(' — ') : (station.nowPlayingTrack ?? '');
  $: listeners = live?.listeners ?? station.listenerCount;
  $: track = { ...stationTrack(station), creator: playing || station.currentProgram || station.genre || 'Radio' };
  $: facts = [
    { name: 'Plays', value: station.genre },
    { name: 'Language', value: station.language },
    { name: 'Country', value: station.country }
  ].filter((f) => f.value);
</script>

<SeoHead
  title="{station.name}: listen live — Arabic Diraco"
  description="Listen live to {station.name}. {station.description ?? ''}"
  image={station.logoUrl}
  type="website"
/>

<div class="au-page">
  <a href="/radio" class="ad-back">Back to Radio</a>

  {#if !station.isLive}
    <p class="ad-alert" role="status">This station was silent the last time we listened. You can try it; often it is back after a while.</p>
  {/if}

  <div class="player-wrap">
    <PlayerPanel
      {track}
      live
      image={station.logoUrl}
      kicker={[station.genre, listeners ? `${listeners.toLocaleString('en-US')} listening` : station.country].filter(Boolean).join(' · ')}
      byline={playing ? `Now playing: ${playing}` : station.currentProgram || station.description || ''}
    >
      <svelte:fragment slot="actions">
        <SaveButton contentId={station.id} contentType="RadioStation" title={station.name} slug={station.slug} author={station.genre ?? ''} />
        <ShareButton title={station.name} url="{$page.data.siteOrigin}{stationHref(station)}" />
      </svelte:fragment>
    </PlayerPanel>
  </div>

  <div class="station-body">
    <section aria-labelledby="about-h">
      <h2 class="au-section-title" id="about-h">About this station</h2>
      {#if station.description}<p class="desc">{station.description}</p>{/if}
      {#if facts.length}
        <dl>
          {#each facts as f}<div><dt>{f.name}</dt><dd>{f.value}</dd></div>{/each}
        </dl>
      {/if}
      {#if station.website}
        <a class="ad-btn ad-btn--outline ad-btn--auto" href={station.website} target="_blank" rel="noopener">Website of {station.name}</a>
        <p class="note">{station.name} makes these programmes, not Arabic Diraco. The sound comes straight from the station.</p>
      {/if}
    </section>

    {#if data.others.length}
      <section aria-labelledby="more-h">
        <div class="au-section-head">
          <h2 class="au-section-title" id="more-h">More stations</h2>
          <a class="au-see-all" href="/radio">See all</a>
        </div>
        <ul class="au-list one">
          {#each data.others as s (s.id)}
            <PlayRow title={s.name} href={stationHref(s)} image={s.logoUrl} details={[s.currentProgram || s.genre, s.country !== station.country && s.country]} track={stationTrack(s)} />
          {/each}
        </ul>
      </section>
    {/if}
  </div>
</div>

<style>
  .player-wrap {
    margin-top: 1rem;
  }

  .station-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 3rem;
    margin-top: 3rem;
  }

  .desc {
    margin: 0.75rem 0 0;
    line-height: 1.7;
    color: var(--ad-text);
  }

  dl {
    margin: 1.25rem 0 1.5rem;
  }

  dl div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem 0;
    border-top: 1px solid var(--ad-line);
  }

  dt {
    color: var(--ad-muted);
  }

  dd {
    margin: 0;
    font-weight: 600;
    text-align: right;
  }

  .note {
    margin: 1rem 0 0;
    font-size: 0.875rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  @media (max-width: 860px) {
    .station-body {
      grid-template-columns: minmax(0, 1fr);
      gap: 2.5rem;
      margin-top: 2rem;
    }
  }
</style>
