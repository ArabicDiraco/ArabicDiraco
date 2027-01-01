<script lang="ts">
  import type { PageData } from '../../routes/cloud/$types';
  import { l, lang, media, t, tx } from '$lib/i18n';
  import AppPhone from '$lib/components/AppPhone.svelte';
  import HomeSteps from './HomeSteps.svelte';
  import { cloudApp, installer } from './app';
  import { size } from './size';

  /** What Telebey Cloud is, for somebody who isn't signed in. */
  export let start: NonNullable<PageData['start']>;

  const alone = cloudApp();
  $: signIn = $l('/login?next=/cloud');
  /** The pictures are of the real pages, in the language of the reader. */
  $: pic = (name: string) => $media(`cloud.${name}`, `/app/cloud${name}${$lang === 'ar' ? 'ar' : ''}.webp`);
  $: screen = (name: string) => $t('Telebey Cloud: {screen}', { screen: $t(name) });

  async function installAndroid(e: MouseEvent) {
    if ($installer) {
      e.preventDefault();
      await $installer.prompt();
      installer.set(null);
    }
  }
</script>

{#if $alone}
  <div class="door">
    <img src="/brand/bey-cloud.svg" alt="" width="240" height="214" />
    <h1>{$t('Telebey Cloud')}</h1>
    <p>{$t('Your photos and files, always with you.')}</p>
    <a class="btn" href={signIn}>{$t('Sign in')}</a>
  </div>
{:else}
  <div class="page">
    <section class="hero">
      <div class="tb-container hero-in">
        <div class="hero-text">
          <h1>{$t('Your photos and files, always with you')}</h1>
          <p>{$t('Keep them in Telebey Cloud and open them on any phone or computer. Everyone gets {size}.', { size: size(start.quotaBytes) })}</p>
          <div class="store-badges" aria-label={$t('Get the Telebey Cloud app')}>
            <a class="store-badge" href="#get-app" aria-label={$t('Download on the App Store for iPhone')}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
              </svg>
              <span><small>{$t('Download for')}</small><strong>Apple iOS</strong></span>
            </a>
            <a class="store-badge" href="#get-app" on:click={installAndroid} aria-label={$t('Get it on Android')}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                <path d="M17.523 15.341a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5m-11.046 0a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5m11.405-6.02 1.997-3.46a.416.416 0 0 0-.152-.567.416.416 0 0 0-.568.152L17.12 8.973C15.565 8.267 13.83 7.87 12 7.87s-3.565.397-5.12 1.103L4.841 5.446a.416.416 0 0 0-.568-.152.416.416 0 0 0-.152.567l1.997 3.46C2.688 11.186.343 14.658 0 18.76h24c-.344-4.102-2.689-7.574-6.118-9.439" />
              </svg>
              <span><small>{$t('Get it on')}</small><strong>Android</strong></span>
            </a>
          </div>
        </div>
        <div class="hero-pic">
          <div class="cut"><AppPhone lazy={false} sizes="310px" src={pic('files')} alt={screen(tx('Files'))} /></div>
          <img class="bey" src="/brand/bey-cloud.svg" alt="" width="220" height="196" />
        </div>
      </div>
    </section>

    {#if start.doors.phone}
      <section class="tb-container split">
        <div class="text">
          <h2>{$t('From phone to computer, without a cable')}</h2>
          <p>{$t('Open Cloud on your computer and choose “From your phone”. Scan the code and pick your photos. They show up on the big screen right away.')}</p>
          <p>{$t('Lost the connection? It goes on where it stopped.')}</p>
        </div>
        <div class="stage stage--blue">
          <div class="cut"><AppPhone sizes="310px" src={pic('send')} alt={screen(tx('Sending photos'))} /></div>
        </div>
      </section>
    {/if}

    <section class="tb-container split flip">
      <div class="text">
        <h2>{$t('All your photos, month by month')}</h2>
        <p>{$t('Every photo and video you keep, whatever folder it’s in. You see small pictures first, so looking around takes little data.')}</p>
      </div>
      <div class="stage stage--mint"><div class="cut"><AppPhone sizes="310px" src={pic('photos')} alt={screen(tx('Photos'))} /></div></div>
    </section>

    <section class="night">
      <div class="tb-container night-in">
        <div class="text">
          <h2>{$t('You decide who sees it')}</h2>
          <p>{$t('Nobody can open your files unless you share them, with one person or with a link.')}</p>
          <p>{$t('Put a password on a link, choose its last day, or let it work only once. Switch it off and it’s closed right away.')}</p>
        </div>
        <div class="hero-pic"><div class="cut"><AppPhone sizes="310px" src={pic('share')} alt={screen(tx('Share'))} /></div></div>
      </div>
    </section>

    <section class="tb-container pair" class:one={!start.doors.requests}>
      {#if start.doors.requests}
        <div class="tile tile--coral">
          <h2>{$t('Ask others for files')}</h2>
          <p>{$t('Collect the photos of a party, or papers from a customer. They don’t need an account.')}</p>
          <div class="cut"><AppPhone sizes="310px" src={pic('ask')} alt={screen(tx('Ask for files'))} /></div>
        </div>
      {/if}
      <div class="tile">
        <h2>{$t('Get it back')}</h2>
        <p>{$t('What you throw away stays in the trash until you empty it. Older versions of a file are kept too.')}</p>
        <div class="cut"><AppPhone sizes="310px" src={pic('versions')} alt={screen(tx('Older versions'))} /></div>
      </div>
    </section>

    <section class="tb-container pair">
      <div class="tile">
        <h2>{$t('AI Models')}</h2>
        <p>{$t('Browse, publish and save ready-to-run CA7, Ollama and ONNX models directly in Telebey Cloud.')}</p>
        <a class="btn" href={$l('/cloud/models')}>{$t('Browse AI models')}</a>
      </div>
      <div class="tile">
        <h2>{$t('Datasets')}</h2>
        <p>{$t('Explore sensor, camera and robotics telemetry datasets, download CSV/JSONL files or save them straight to your Drive.')}</p>
        <a class="btn" href={$l('/cloud/datasets')}>{$t('Explore datasets')}</a>
      </div>
    </section>

    <section class="tb-container" id="get-app">
      <div class="end">
        <img src="/brand/cloud-icon.svg" alt="" width="112" height="112" loading="lazy" />
        <h2>{$t('Put Cloud on your home screen')}</h2>
        <p>{$t('It gets its own icon and opens like an app.')}</p>
        <div class="steps"><HomeSteps /></div>
        <a class="btn" href={signIn}>{$t('Sign in')}</a>
      </div>
    </section>
  </div>
{/if}

<style>
  .page { --gap: clamp(4.5rem, 10vw, 8.5rem); display: grid; gap: var(--gap); padding-bottom: var(--gap); overflow-x: clip; }
  .page > * { min-width: 0; }
  h1 { font-size: clamp(2.7rem, 6.4vw, 5.2rem); }
  h2 { font-size: clamp(2.2rem, 4.6vw, 3.6rem); line-height: 1; }
  :global([dir='rtl']) .page :is(h1, h2) { line-height: 1.3; }
  p { font-size: clamp(1.1rem, 1.6vw, 1.3rem); }
  .text { display: grid; justify-items: start; gap: 1.25rem; max-width: 30rem; }

  /* A phone that rises out of the bottom edge of its panel. */
  .cut { display: grid; justify-items: center; align-items: start; width: 100%; height: clamp(24rem, 44vw, 33rem); overflow: hidden; }
  .cut > :global(.phone) { width: min(76%, 310px); }

  .hero { background: var(--yellow); }
  .hero-in, .night-in { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 2rem; align-items: center; }
  .hero-in { padding-top: clamp(2rem, 5vw, 4rem); }
  .hero-text { display: grid; justify-items: start; gap: 1.25rem; padding-bottom: clamp(2rem, 5vw, 4rem); }
  .hero-text p { max-width: 27rem; color: var(--ink); }
  .store-badges { display: flex; flex-wrap: nowrap; align-items: center; gap: 0.65rem; }
  .store-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.5rem 0.95rem;
    border-radius: 12px;
    background: #0b0f17;
    color: #ffffff;
    border: 1px solid rgba(255, 255, 255, 0.16);
    text-decoration: none;
    line-height: 1.15;
    white-space: nowrap;
    box-shadow: 0 2px 10px rgba(16, 32, 58, 0.18);
    transition: background-color 140ms ease, transform 140ms ease;
  }
  .store-badge:hover { background: #1c2433; transform: translateY(-1px); }
  .store-badge span { display: grid; text-align: start; }
  .store-badge small { font-size: 0.68rem; font-weight: 500; opacity: 0.85; letter-spacing: 0.01em; }
  .store-badge strong { font-size: 0.95rem; font-weight: 700; letter-spacing: -0.01em; }
  .hero-pic { position: relative; align-self: end; }
  .hero-pic .cut > :global(.phone) { width: min(78%, 340px); }
  .bey { position: absolute; inset-inline-start: -5.5rem; bottom: 1.5rem; width: clamp(130px, 17vw, 215px); height: auto; }

  .split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: clamp(2rem, 7vw, 6rem); align-items: center; }
  .flip .text { order: 1; }
  .flip { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); }
  .stage { position: relative; padding-top: clamp(2rem, 5vw, 4rem); border-radius: clamp(24px, 4vw, 44px); background: #cfe6fc; }
  .stage--mint { background: #c4eee1; }
  .stage--blue { background: var(--blue); }

  .night { background: var(--ink); color: #dbe6f5; }
  .night h2 { color: #fff; }
  .night .text { padding-block: 3rem; }
  /* The phone's own edge is as dark as this section. */
  .night .cut > :global(.phone) { background: #35507c; }
  .night .cut { margin-top: clamp(2rem, 5vw, 4rem); }

  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.5rem; }
  .pair.one { grid-template-columns: minmax(0, 1fr); }
  .tile { display: grid; grid-template-rows: auto 1fr auto; justify-items: start; gap: 0.9rem; padding: clamp(1.75rem, 4vw, 3rem) clamp(1.5rem, 4vw, 3rem) 0; border-radius: clamp(24px, 4vw, 44px); background: #cfe6fc; color: var(--ink); }
  .tile--coral { background: #ffd3c8; }
  .tile .cut { height: clamp(20rem, 34vw, 26rem); margin-top: 1.25rem; }

  .end { display: grid; justify-items: center; gap: 1rem; padding: clamp(3rem, 7vw, 5.5rem) 1.5rem; border-radius: clamp(24px, 4vw, 44px); background: var(--pale); text-align: center; }
  .steps { width: min(100%, 40rem); margin-block: 1rem; }

  /* Opened from its own icon there is no site around it, so this is like the first screen of an app. */
  .door { display: grid; justify-items: center; align-content: center; gap: 0.75rem; min-height: 88dvh; padding: 2rem 1.5rem; text-align: center; }
  .door h1 { margin-top: 1rem; font-size: 2.4rem; }
  .door .btn { width: min(100%, 20rem); margin-top: 1.5rem; border-radius: 99px; }

  @media (prefers-reduced-motion: no-preference) {
    .bey { animation: float 6s ease-in-out infinite; }
    @keyframes float { 50% { transform: translateY(-10px); } }
    @supports (animation-timeline: view()) {
      .split .cut > :global(.phone), .night .cut > :global(.phone), .tile .cut > :global(.phone) { animation: rise linear both; animation-timeline: view(); animation-range: entry 0% cover 45%; }
    }
  }
  @keyframes rise { from { transform: translateY(35%); } }

  @media (max-width: 760px) {
    .hero-in, .night-in, .split, .pair { grid-template-columns: minmax(0, 1fr); }
    .hero-text { justify-items: center; text-align: center; padding-bottom: 0; }
    .hero-text p { margin-inline: auto; }
    .store-badges { justify-content: center; }
    .flip .text { order: 0; }
    .night .text { padding-bottom: 0; }
    .cut, .tile .cut { height: 25rem; }
    .bey { inset-inline-start: -0.4rem; bottom: 1rem; width: 118px; }
  }
</style>
