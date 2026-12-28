<script lang="ts">
  import { page } from '$app/stores';
  import SeoHead from '$components/common/SeoHead.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import { day, shortDay } from '$lib/listen';
  import { playbackController, playerStore } from '$lib/stores/player';
  import { channelHref, channels, liveOnYouTube, livePlayer, videoOnYouTube, videoPicture, videoPlayer, type Video } from '$lib/tv';

  export let data;

  const languages = ['Arabic', 'English'] as const;

  /** Nothing comes from YouTube before someone presses play. */
  let on = false;
  let video: Video | null = null;

  // Another channel: back to its broadcast, which plays at once when the last one did.
  let last = data.channel.slug;
  $: if (data.channel.slug !== last) {
    last = data.channel.slug;
    video = null;
  }

  $: channel = data.channel;
  $: src = video ? videoPlayer(video) : livePlayer(channel);
  $: title = video?.title ?? channel.name;

  let stage: HTMLElement;

  function play(next: Video | null) {
    if ($playerStore.isPlaying) playbackController.togglePlay();
    video = next;
    on = true;
    if (next) stage.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  /** A new tab stays a new tab; an ordinary click plays it here. */
  function choose(e: MouseEvent, v: Video) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    play(v);
  }
</script>

<SeoHead
  title={$page.params.channel ? `${channel.name}: watch live — Arabic Diraco` : 'Live TV: news channels in Arabic and English — Arabic Diraco'}
  description={$page.params.channel
    ? `Watch ${channel.name} live, in ${channel.language}, and its newest videos.`
    : 'Watch news channels live: Al Arabiya, Sky News Arabia, CNBC Arabia, Al Jazeera English, Bloomberg and more. In Arabic and English.'}
/>

<div class="au-page">
  <header class="au-hero">
    <div>
      <h1 class="au-hero-big">Live TV</h1>
      <p class="lead">News channels in Arabic and English that broadcast all day, with their newest videos.</p>
    </div>
  </header>

  <div class="tv">
    <div class="watch">
      <div class="stage" bind:this={stage}>
        {#if on}
          <!-- A new one each time: another address in the same one would fill the back button. -->
          {#key src}
            <iframe
              {src}
              {title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowfullscreen
              referrerpolicy="strict-origin-when-cross-origin"
            ></iframe>
          {/key}
        {:else}
          <CoverArt title={channel.name} ratio="16 / 9" />
          <button type="button" class="start" on:click={() => play(null)} aria-label="Watch {channel.name} live">
            <span class="disc"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg></span>
          </button>
        {/if}
      </div>

      <div class="now">
        <div class="now-text">
          <h2 class="au-section-title" dir="auto">{title}</h2>
          <p>{video ? `${channel.name} · ${day(video.published)}` : `Live, in ${channel.language}. ${channel.about}`}</p>
        </div>
        <div class="now-links">
          {#if video}<button type="button" class="ad-btn ad-btn--auto" on:click={() => play(null)}>Back to live</button>{/if}
          <a class="ad-btn ad-btn--outline ad-btn--auto" href={video ? videoOnYouTube(video) : liveOnYouTube(channel)} target="_blank" rel="noopener">Open on YouTube</a>
        </div>
      </div>
    </div>

    <nav aria-label="Channels">
      {#each languages as language}
        <h2>In {language}</h2>
        <ul>
          {#each channels.filter((c) => c.language === language) as c (c.slug)}
            <li>
              <a href={channelHref(c)} aria-current={c.slug === channel.slug ? 'true' : undefined} data-sveltekit-noscroll>
                <strong>{c.name}</strong>
                <span>{c.about}</span>
              </a>
            </li>
          {/each}
        </ul>
      {/each}
    </nav>

    {#if data.videos.length}
      <section class="videos" aria-labelledby="videos-h">
        <h2 class="au-section-title" id="videos-h">New from {channel.name}</h2>
        <ul>
          {#each data.videos as v (v.id)}
            <li class:playing={video?.id === v.id}>
              <div class="pic">
                <CoverArt title={channel.name} image={videoPicture(v)} ratio="16 / 9" size={480} />
              </div>
              <div>
                <h3 dir="auto"><a href={videoOnYouTube(v)} target="_blank" rel="noopener" on:click={(e) => choose(e, v)}>{v.title}</a></h3>
                <p>{shortDay(v.published)}</p>
              </div>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>

  <p class="about">
    The channels make these programmes themselves and show them on YouTube. Only when you press play does the picture come from there, and
    then YouTube sees that you watch.
  </p>
</div>

<style>
  .lead {
    max-width: 34rem;
    margin: 0.75rem 0 0;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .tv {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 17rem;
    grid-template-rows: auto 1fr;
    gap: 2.5rem 3rem;
    align-items: start;
  }

  .watch {
    min-width: 0;
  }

  .stage {
    position: relative;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border-radius: 1rem;
    background: var(--ad-ink);
    /* Not under the bar at the top when a video scrolls it into view. */
    scroll-margin-top: 5rem;
  }

  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }

  .start {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: end start;
    width: 100%;
    padding: 1.25rem;
  }

  .disc {
    display: grid;
    place-items: center;
    width: 4rem;
    height: 4rem;
    border-radius: 50%;
    background: var(--ad-ink);
    color: #ffffff;
    box-shadow: var(--shadow-lg);
    transition: transform 0.15s ease;
  }

  .start:hover .disc {
    transform: scale(1.05);
  }

  .disc svg {
    width: 1.75rem;
    height: 1.75rem;
  }

  .now {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem 1.5rem;
    margin-top: 1.25rem;
  }

  .now-text {
    min-width: 0;
  }

  .now h2 {
    text-align: left;
    overflow-wrap: anywhere;
  }

  .now p {
    margin: 0.25rem 0 0;
    font-size: 0.9375rem;
    color: var(--ad-muted);
  }

  .now-links {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    gap: 0.625rem;
  }

  nav {
    grid-column: 2;
    grid-row: 1 / 3;
  }

  nav h2 {
    margin: 0 0 0.5rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  nav ul {
    margin: 0 0 1.5rem;
    padding: 0;
    list-style: none;
  }

  nav a {
    display: grid;
    gap: 0.125rem;
    margin: 0 -0.75rem;
    padding: 0.5rem 0.75rem;
    border-radius: 12px;
    font-size: 0.8125rem;
    line-height: 1.35;
    color: var(--ad-muted);
    text-decoration: none;
  }

  nav a:hover {
    background: var(--ad-band);
  }

  nav a[aria-current] {
    background: var(--ad-fill);
  }

  nav strong {
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .videos {
    grid-column: 1;
    min-width: 0;
  }

  .videos ul {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.75rem 1.25rem;
    margin: 1.25rem 0 0;
    padding: 0;
    list-style: none;
  }

  .videos li {
    position: relative;
    min-width: 0;
  }

  .videos h3 {
    display: -webkit-box;
    margin: 0.625rem 0 0;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    font-size: 0.9375rem;
    font-weight: 600;
    line-height: 1.35;
    text-align: left;
  }

  .videos a {
    color: var(--ad-ink);
    text-decoration: none;
  }

  /* The whole card can be pressed. */
  .videos a::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  .videos li:hover a,
  .playing a {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .videos p {
    margin: 0.25rem 0 0;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .about {
    max-width: 42rem;
    margin: 3rem 0 0;
    font-size: 0.875rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  @media (max-width: 960px) {
    .tv {
      grid-template-columns: minmax(0, 1fr);
      gap: 1.5rem;
    }

    nav,
    .videos {
      grid-column: 1;
      grid-row: auto;
    }

    /* One row of pills to push aside, as with the kinds of stations. */
    nav {
      display: flex;
      gap: 0.5rem;
      margin: 0 calc(-1 * var(--gutter));
      padding: 0 var(--gutter);
      overflow-x: auto;
      scrollbar-width: none;
    }

    nav h2,
    nav span {
      display: none;
    }

    nav ul {
      display: flex;
      gap: 0.5rem;
      margin: 0;
    }

    nav a {
      margin: 0;
      padding: 0.5rem 1rem;
      border-radius: 999px;
      background: var(--ad-fill);
      white-space: nowrap;
    }

    nav a[aria-current] {
      background: var(--ad-ink);
    }

    nav strong {
      font-size: 0.875rem;
    }

    nav a[aria-current] strong {
      color: #ffffff;
    }
  }

  @media (max-width: 640px) {
    .stage {
      margin-inline: -1.25rem;
      border-radius: 0;
    }

    .stage :global(.cover) {
      border-radius: 0;
    }

    .now {
      flex-direction: column;
    }

    .videos ul {
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }

    .videos li {
      display: grid;
      grid-template-columns: 8.5rem minmax(0, 1fr);
      gap: 0.875rem;
      align-items: center;
    }

    .videos h3 {
      margin: 0;
    }
  }
</style>
