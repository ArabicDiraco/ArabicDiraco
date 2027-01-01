<script lang="ts">
  import { createEventDispatcher, onMount, tick } from 'svelte';
  import type { TelebeyPlan } from '$lib/data/telebey';
  import { lang, t } from '$lib/i18n';
  import { fits, STAR } from '$lib/star';
  import Backdrop from './Backdrop.svelte';

  /**
   * What is behind the card at the top of the home page: a photo, or the film with the deals. The film shows the park with an empty
   * stage, and the real plans land on it here, so the prices are always the ones we charge. Draw it with scripts/build-film.mjs.
   */
  export let plans: TelebeyPlan[];
  /** A photo, or a film from Admin. Those come without deals. */
  export let own = '';
  /** Where a click on a deal goes. */
  export let to = '/plans';

  // The clock of the film: a deal every three seconds. It starts partway the first one and has four before it starts again.
  const ACT = 3, DEALS = 4, START = 1.6, LEAVES = 2.7;
  const dispatch = createEventDispatcher<{ pick: string }>();
  const isVideo = (file: string) => /\.(mp4|webm)$/i.test(file);
  const first = Math.max(0, plans.findIndex((p) => p.popular));

  let film: HTMLVideoElement | undefined;
  let box: HTMLElement;
  let moving = false, stopped = false, seen = true, wide = false;
  let act = 0, turn = first, leaving = false;
  let timer: ReturnType<typeof setTimeout>;

  $: plan = plans[turn % plans.length];
  $: side = $lang === 'ar' ? 'wide-rtl' : 'wide';
  $: shot = wide ? side : 'phone';
  $: source = own || `/film/${shot}.mp4`;
  $: if (source) act = 0;
  $: if (moving) run(source, seen && !stopped);

  /** Puts the next deal on stage at the moment everybody in the film looks up. */
  function follow() {
    clearTimeout(timer);
    if (!film || film.paused || own) return;
    const clock = film.currentTime + START + 0.04, at = clock % ACT, now = Math.floor(clock / ACT) % DEALS;
    if (now !== act) { act = now; turn += 1; }
    leaving = at > LEAVES;
    timer = setTimeout(follow, Math.max(40, ((leaving ? ACT : LEAVES) - at) * 1000));
  }

  /** A film that stands still keeps a deal on the stage. */
  function hold() {
    clearTimeout(timer);
    leaving = false;
  }

  async function run(_source: string, play: boolean) {
    await tick();
    if (!film) return;
    if (!play) film.pause();
    // iPhones that save power don't play films by themselves. They keep the picture.
    else film.play().catch((e) => { if (e?.name === 'NotAllowedError') moving = false; });
  }

  // The film waits until the rest of the page is there. People who want less movement or less data, or whose connection
  // is slow, keep the still picture: the film would hold up the page they tap next.
  onMount(() => {
    const line = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const slow = () => /[23]g/.test(line?.effectiveType ?? '') || ((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.loadEventStart ?? 0) > 6000;
    if (line?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches || (own && !isVideo(own))) return;
    const size = matchMedia('(min-width: 861px)');
    const fit = () => (wide = size.matches);
    const start = () => (moving = !slow());
    const view = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    fit();
    size.addEventListener('change', fit);
    view.observe(box);
    if (document.readyState === 'complete') start();
    else addEventListener('load', start, { once: true });
    return () => {
      clearTimeout(timer);
      view.disconnect();
      size.removeEventListener('change', fit);
      removeEventListener('load', start);
    };
  });

</script>

<div class="film" bind:this={box}>
  <div class="frame" class:own aria-hidden="true">
    {#if !own}
      <picture>
        <source media="(min-width: 861px)" srcset="/film/{side}.webp" width="1920" height="1080" />
        <img src="/film/phone.webp" alt="" width="1104" height="856" fetchpriority="high" />
      </picture>
    {:else if !isVideo(own)}
      <Backdrop src={own} />
    {/if}
    {#if own ? isVideo(own) : moving}
      {#key source}
        <video bind:this={film} src={source} poster={own ? undefined : `/film/${shot}.webp`} loop muted playsinline preload={own ? 'metadata' : 'auto'} on:playing={follow} on:pause={hold}></video>
      {/key}
    {/if}
    {#if plan && !own}
      {#key turn}
        <a class="deal {plan.tone}" class:lands={turn !== first} class:leaving href={to} tabindex="-1" on:click={() => dispatch('pick', plan.id)}>
          <svg viewBox="-250 -520 500 580">
            <path class="sim" d="M-158 -500H112L190 -422V-32Q190 0 158 0H-158Q-190 0 -190 -32V-468Q-190 -500 -158 -500Z" stroke-width="9" />
            <text x="-14" y="-412" font-size={fits($t(plan.name), 44, 640)}>{$t(plan.name)}</text>
            <text y="-268" font-size={fits($t(plan.data), 164, 560)}>{$t(plan.data)}</text>
            <g fill="#fff" stroke-width="6"><rect x="-150" y="-172" width="136" height="106" rx="18" /><path fill="none" d="M-104 -172v106M-60 -172v106M-150 -119h46M-60 -119h46" /></g>
            <g transform="translate(118 -96) rotate(-7)">
              <g class="price">
                <path fill="#fff" d={STAR} stroke-width="8" />
                <text y="14" font-size={fits(`$${plan.price}`, 84, 290)}>${plan.price}</text>
                <text y="51" font-size={fits($t('for {n} days', { n: plan.days ?? 30 }), 32, 370)}>{$t('for {n} days', { n: plan.days ?? 30 })}</text>
              </g>
            </g>
          </svg>
        </a>
      {/key}
    {/if}
  </div>
  {#if moving}
    <button type="button" aria-label={stopped ? $t('Play the film') : $t('Stop the film')} on:click={() => (stopped = !stopped)}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d={stopped ? 'M8 5.200v13.600L19 12Z' : 'M7 5h3.500v14H7ZM13.500 5H17v14h-3.500Z'} /></svg>
    </button>
  {/if}
</div>

<style>
  /* Sizes and places follow SHOTS in scripts/build-film.mjs: on phones the stage is in the middle, on wide screens beside the card. */
  .film { position: relative; overflow: hidden; background: #a9d7fb; }
  .frame { position: relative; width: 100%; margin-top: -5.6%; aspect-ratio: 1200 / 930; }
  .frame :global(img), video { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; }
  .frame.own { margin-top: 0; aspect-ratio: 1104 / 856; }

  .deal { --tone: var(--yellow); position: absolute; left: 29.167%; top: 17.634%; width: 41.667%; transform-origin: 50% 89.655%; }
  .coral { --tone: #ff8a6e; }
  .mint { --tone: #5fd6b4; }
  .blue { --tone: #7cc2f8; }
  .deal svg { display: block; width: 100%; overflow: visible; stroke: var(--ink); stroke-linejoin: round; stroke-linecap: round; }
  .sim { fill: var(--tone); }
  text { font-family: var(--font-display); font-weight: 900; fill: var(--ink); stroke: none; text-anchor: middle; }
  .price { transform-box: fill-box; transform-origin: center; }

  /* It touches the stage after 0.45 seconds, when the film has its hop and its paper. */
  .lands { animation: land 0.75s; }
  .lands .price { animation: pop 0.35s 0.68s ease-out backwards; }
  .leaving { animation: leave 0.3s forwards; }
  @keyframes land {
    0% { transform: translateY(-150%) rotate(-9deg); animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.6); }
    60% { transform: none; animation-timing-function: ease-out; }
    72% { transform: scale(1.07, 0.89); }
    86% { transform: scale(0.985, 1.025); }
    100% { transform: none; }
  }
  @keyframes pop { 0% { transform: scale(0); } 65% { transform: scale(1.16); } 100% { transform: none; } }
  @keyframes leave { 0% { transform: none; } 30% { transform: scale(1.05, 0.93); } 100% { transform: translateY(-150%) rotate(7deg); } }

  button { position: absolute; top: 0.6rem; inset-inline-end: 0.6rem; display: grid; place-items: center; width: 2.1rem; height: 2.1rem; padding: 0; border: 0; border-radius: 50%; background: rgb(255 255 255 / 0.6); color: var(--ink); }
  button:hover { background: #fff; }

  @media (min-width: 861px) {
    .film { height: min(45vw, calc(100svh - 11.5rem)); min-height: 27rem; }
    .frame { position: absolute; top: 50%; margin: 0; aspect-ratio: 16 / 9; transform: translateY(-45%); }
    .frame.own { inset: 0; height: 100%; aspect-ratio: auto; transform: none; }
    .own :global(img) { object-position: 50% 20%; }
    .deal { left: auto; inset-inline-start: 57.292%; top: 25%; width: 26.042%; }
    button { top: 1rem; inset-inline-end: 1rem; }
  }
</style>
