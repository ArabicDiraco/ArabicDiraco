<script lang="ts">
  import { createEventDispatcher, onMount, tick } from 'svelte';
  import type { Assets, BackWords } from './face';
  import { flatCard } from './flat';
  import { BACKDROPS, DESIGNS, FINISHES, NAME_MAX, PATTERNS, cleanName, designOf, fromDesign, plainColours, shuffled, type CardRecipe, type Design } from './recipe';
  import { canvasPicture, ending, hand, toPicture, toVideo, videoType } from './save';
  import type { Stage } from './scene';
  import { createStrip, stripSize, type Strip } from './strip';

  /** The card someone is making. Use `bind:recipe`. */
  export let recipe: CardRecipe;
  export let assets: Assets;
  export let stickers: { name: string; label: string }[] = [];
  /** Pictures of the first card, for the moments before the 3D one is there: one for phones and one for wide screens. */
  export let poster: { phone: string; wide: string } | null = null;
  /** The address that opens this card again. Without it there is no "Copy link". */
  export let link: ((recipe: CardRecipe) => string) | null = null;
  /** Only to read, with `bind:flat`: this browser can't draw in 3D, so the card lies flat. */
  export let flat = false;
  /** For a card of a bank. The bank decides the name, so nobody can type one. */
  export let fixedName = false;
  /** "Picture" is the black button. Not when the app puts a more important one before it, in the slot `save`. */
  export let pictureFirst = true;
  /** What stands on the back. */
  export let words: BackWords = { made: 'Made with Arabic Diraco', not: 'This is a design. It can’t pay.' };

  const dispatch = createEventDispatcher<{ change: CardRecipe }>();
  const emptyName = 'Your name';
  const finishNames = { satin: 'Satin', glass: 'Glossy', metal: 'Metal' } as const;
  const placeNames = { glass: 'Ribbed glass', dunes: 'Dunes', studio: 'Studio' } as const;
  /** Seconds of one round of "Play". The same as in scene.ts, which is only fetched later. */
  const ROUND = 9;

  type Tab = 'design' | 'colours' | 'name' | 'finish' | 'sticker' | 'place' | 'save';
  const tabs: [Tab, string][] = [['design', 'Design'], ['colours', 'Colours'], ['name', 'Name'], ['finish', 'Finish'], ['sticker', 'Sticker'], ['place', 'Background']];
  let tab: Tab = 'design';
  function show(id: Tab, button: HTMLElement) {
    tab = id;
    // On a phone the row goes on beyond the edge.
    const line = button.parentElement!;
    line.scrollTo({ left: button.offsetLeft - (line.clientWidth - button.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' });
  }
  $: shownTabs = tabs.filter(([id]) => (id !== 'sticker' || stickers.length) && (id !== 'name' || !fixedName));

  // ---- The 3D card ----------------------------------------------------------------------------------------------------
  let box: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let flatCanvas: HTMLCanvasElement;
  let stage: Stage | null = null;
  /** There when the first 3D picture is drawn. */
  let ready = false;
  /** The picture that stood there before stays until the 3D one covers it. */
  let covered = false;
  let playing = false;
  let still = false;
  /** The page runs. Only then a colour can be chosen. */
  let here = false;
  const next = { spin: false };

  $: if (stage) {
    void stage.set(recipe, { spin: next.spin });
    next.spin = false;
  }
  $: if (flat && flatCanvas) void flatCard(flatCanvas, recipe, assets, emptyName, 1012);

  function change(part: Partial<CardRecipe>, spin = false) {
    next.spin = spin;
    recipe = { ...recipe, ...part };
    dispatch('change', recipe);
  }

  onMount(() => {
    still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    here = true;
    let gone = false;
    let watcher: IntersectionObserver | undefined;
    void (async () => {
      try {
        const { createStage } = await import('./scene');
        if (gone) return;
        const made = createStage(canvas, recipe, { assets, emptyName, words, still, onplaying: (on) => (playing = on) });
        stage = made;
        await made.ready;
        ready = true;
        setTimeout(() => (covered = true), 600);
        watcher = new IntersectionObserver(([entry]) => made.show(entry.isIntersecting));
        watcher.observe(box);
      } catch {
        flat = !gone;
      }
    })();
    /** Until this is done, and in browsers that can't, there are plain cards in the row. */
    const paintRow = async () => {
      const made = await createStrip(stripCanvas);
      await made?.fill(DESIGNS);
      if (gone) return made?.dispose();
      made?.own(own);
      strip = made;
      fitStrip();
    };
    fitStrip();
    void paintRow();
    // A phone can take the memory of a drawing away while the page is out of sight, and give it back.
    stripCanvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    stripCanvas.addEventListener('webglcontextrestored', paintRow);
    video = videoType() !== null;
    return () => {
      gone = true;
      stop?.abort();
      watcher?.disconnect();
      stage?.dispose();
      strip?.dispose();
    };
  });

  // Drag to turn it, tap to see the other side. Up and down scrolls the page.
  let finger: { id: number; x: number; y: number; at: number; from: number; moved: number } | null = null;
  function down(e: PointerEvent) {
    if (!stage || stop || (e.pointerType === 'mouse' && e.button !== 0)) return;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, from: e.timeStamp, moved: 0 };
    canvas.setPointerCapture(e.pointerId);
    stage.hold();
  }
  function moved(e: PointerEvent) {
    if (!finger || finger.id !== e.pointerId) return;
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    stage?.drag(dx, dy, (e.timeStamp - finger.at) / 1000);
    finger = { ...finger, x: e.clientX, y: e.clientY, at: e.timeStamp, moved: finger.moved + Math.abs(dx) + Math.abs(dy) };
  }
  function up(e: PointerEvent) {
    if (!finger || finger.id !== e.pointerId) return;
    const tapped = e.type === 'pointerup' && finger.moved < 8 && e.timeStamp - finger.from < 400;
    finger = null;
    stage?.letGo();
    if (tapped) stage?.turnOver();
  }

  // ---- The row of designs ---------------------------------------------------------------------------------------------
  let row: HTMLDivElement;
  let stripCanvas: HTMLCanvasElement;
  let strip: Strip = null;
  let width = 0;
  let size = stripSize(390);
  let settling: ReturnType<typeof setTimeout> | undefined;

  type Look = Pick<CardRecipe, 'style' | 'colours' | 'seed' | 'finish' | 'backdrop'>;
  /** The one someone made. It stays the first in the row while they look at the others. */
  let own: Look | null = null;
  $: ready_made = designOf(recipe);
  $: if (!ready_made) own = { style: recipe.style, colours: recipe.colours, seed: recipe.seed, finish: recipe.finish, backdrop: recipe.backdrop };
  $: looks = (own ? [own, ...DESIGNS] : DESIGNS) as (Look | Design)[];
  $: chosen = ready_made ? DESIGNS.indexOf(ready_made) + (own ? 1 : 0) : 0;
  $: label = ready_made ? { name: ready_made.name, ar: ready_made.ar } : { name: 'Yours', ar: 'تصميمك' };
  const nameOf = (l: Look | Design) => ('name' in l ? l.name : 'Yours');

  let count = DESIGNS.length;
  $: repaint(looks);
  function repaint(all: (Look | Design)[]) {
    strip?.own(own);
    if (all.length !== count) {
      count = all.length;
      void tick().then(() => goTo(chosen, false));
    }
    draw();
  }
  $: if (width) fitStrip();
  function fitStrip() {
    if (!row || !width) return;
    size = strip?.resize(width) ?? stripSize(width);
    void tick().then(() => goTo(chosen, false));
  }
  function draw() {
    if (row) strip?.draw(row.scrollLeft / size.pitch, [255, 255, 255]);
  }
  function goTo(i: number, smooth = true) {
    row?.scrollTo({ left: i * size.pitch, behavior: smooth && !still ? 'smooth' : 'auto' });
    draw();
  }
  function scrolled() {
    draw();
    clearTimeout(settling);
    settling = setTimeout(() => {
      const i = Math.min(looks.length - 1, Math.max(0, Math.round(row.scrollLeft / size.pitch)));
      if (width && i !== chosen) choose(i);
    }, 110);
  }

  /** A finish or background that someone chose stays when they look at other designs. */
  const kept = { finish: false, backdrop: false };
  function choose(i: number) {
    const { finish, backdrop } = recipe;
    const look = fromDesign(looks[i] as Design, { name: recipe.name, sticker: recipe.sticker });
    if (kept.finish) look.finish = finish;
    if (kept.backdrop) look.backdrop = backdrop;
    change(look, true);
  }
  function pick(i: number) {
    if (i === chosen) return;
    choose(i);
    goTo(i);
  }
  function key(e: KeyboardEvent) {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const i = Math.min(looks.length - 1, Math.max(0, chosen + by));
    pick(i);
    void tick().then(() => (row.children[i] as HTMLElement)?.focus({ preventScroll: true }));
  }
  function shuffle() {
    change(shuffled(recipe), true);
    void tick().then(() => goTo(0));
  }
  function colour(i: number, to: string) {
    const colours = [...recipe.colours] as CardRecipe['colours'];
    colours[i] = to;
    change({ colours });
  }

  // ---- Saving -----------------------------------------------------------------------------------------------------------
  let video = false;
  let busy: '' | 'picture' | 'wallpaper' | 'video' = '';
  let said = '';
  let failed = false;
  let part = 0;
  let film: Blob | null = null;
  let stop: AbortController | null = null;
  const fileName = (what: string, blob: Blob) => `my-card${what}.${ending(blob)}`;
  const say = (text: string, bad = false) => { said = text; failed = bad; };
  // A video shows the card as it was: after a change it has to be made again.
  $: if (recipe) film = null;

  async function deliver(blob: Blob, what: string) {
    const how = await hand(blob, fileName(what, blob));
    say(how === 'cancelled' ? '' : how === 'saved' ? 'Saved to your device.' : 'Done.');
  }
  async function picture(kind: 'picture' | 'wallpaper') {
    busy = kind;
    say('');
    try {
      const blob = stage ? await toPicture(stage, kind === 'picture' ? 2400 : 1290, kind === 'picture' ? 1800 : 2796) : await canvasPicture(flatCanvas);
      await deliver(blob, kind === 'picture' ? '' : '-wallpaper');
    } catch {
      say('The picture could not be made. Please try again.', true);
    } finally {
      busy = '';
    }
  }
  async function makeVideo() {
    if (film) return deliver(film, '');
    if (!stage) return;
    busy = 'video';
    part = 0;
    say('');
    stop = new AbortController();
    try {
      film = await toVideo(stage, ROUND, (p) => (part = p), stop.signal);
      say('Your video is ready.');
    } catch (error) {
      if (!(error instanceof DOMException)) say('The video could not be made on this device. The picture still works.', true);
    } finally {
      busy = '';
      stop = null;
    }
  }
  async function copyLink() {
    if (!link) return;
    const address = link(recipe);
    try {
      if (matchMedia('(pointer: coarse)').matches && navigator.share) await navigator.share({ url: address });
      else {
        await navigator.clipboard.writeText(address);
        say('Link copied. It opens this card, with the name on it.');
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) say(`This is the link: ${address}`);
    }
  }
</script>

<div class="cm">
  <div class="all">
    <div class="left">
      <div
        class="stage"
        class:ready
        class:held={finger}
        bind:this={box}
        role="img"
        aria-label="Your card: {label.name}, {finishNames[recipe.finish].toLowerCase()}{recipe.name ? `, with the name ${recipe.name}` : ''}"
      >
        {#if poster && !covered && !flat}
          <picture>
            <source media="(min-width: 900px)" srcset={poster.wide} />
            <img src={poster.phone} alt="" fetchpriority="high" />
          </picture>
        {/if}
        <canvas
          bind:this={canvas}
          hidden={flat}
          on:pointerdown={down}
          on:pointermove={moved}
          on:pointerup={up}
          on:pointercancel={up}
        ></canvas>
        {#if flat}
          <canvas class="flat" bind:this={flatCanvas} style="background: {plainColours(recipe)}"></canvas>
        {/if}
      </div>

      <div class="tools">
        {#if !flat}
          <button type="button" class="tool" disabled={!ready || busy === 'video'} on:click={() => stage?.play(!playing)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{#if playing}<path d="M7 6h3.4v12H7zM13.6 6H17v12h-3.4z" fill="currentColor" stroke="none" />{:else}<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke-linejoin="round" />{/if}</svg>{playing ? 'Stop' : 'Play'}
          </button>
          <button type="button" class="tool" aria-label="Turn over" disabled={!ready || busy === 'video'} on:click={() => stage?.turnOver()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 0 1 13.7-4.6L20 8.6M20 4v4.6h-4.6M20 13a8 8 0 0 1-13.7 4.6L4 15.4M4 20v-4.6h4.6" /></svg>Turn
          </button>
        {/if}
        <button type="button" class="tool" disabled={busy === 'video'} on:click={shuffle}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3.5c2 0 3.2 1 4.2 2.6l2.6 4.8c1 1.6 2.2 2.6 4.2 2.6H21M3 17h3.5c1.5 0 2.6-.6 3.4-1.6M13.9 8.6c.8-1 1.9-1.6 3.4-1.6H21M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5" /></svg>Shuffle
        </button>
        <button type="button" class="tool main" aria-pressed={tab === 'save'} on:click={() => (tab = tab === 'save' ? 'design' : 'save')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.8 12 15.3l4.5-4.5M5 19.5h14" /></svg>Save
        </button>
      </div>

      <section class:here={tab === 'save'} class="save">
        <h2>Save</h2>
        <slot name="save" />
        <div class="saves">
          <button type="button" class="btn" class:main={pictureFirst} disabled={!!busy || (!ready && !flat)} on:click={() => picture('picture')}>{busy === 'picture' ? 'Making it…' : 'Picture'}</button>
          {#if !flat}
            <button type="button" class="btn" disabled={!!busy || !ready} on:click={() => picture('wallpaper')}>{busy === 'wallpaper' ? 'Making it…' : 'Wallpaper'}</button>
            {#if video}
              {#if busy === 'video'}
                <button type="button" class="btn" on:click={() => stop?.abort()}>Stop</button>
              {:else}
                <button type="button" class="btn" class:main={film} disabled={!!busy || !ready} on:click={makeVideo}>{film ? 'Save the video' : 'Video'}</button>
              {/if}
            {/if}
          {/if}
          {#if link}<button type="button" class="btn" disabled={!!busy} on:click={copyLink}>Share a link</button>{/if}
        </div>
        {#if busy === 'video'}<p class="said">Making the video: {Math.min(ROUND, Math.ceil(part * ROUND))} of {ROUND} seconds.</p>{/if}
        <p class="said" class:failed role="status">{#if said && !failed}<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><path d="m7.4 12.4 3 3 6.2-6.6" /></svg>{/if}{said}</p>
      </section>
    </div>

    <div class="right">
      <div class="tabs" role="group" aria-label="What to change">
        {#each shownTabs as [id, name]}
          <button type="button" class="pill" class:on={tab === id} aria-pressed={tab === id} on:click={(e) => show(id, e.currentTarget)}>{name}</button>
        {/each}
      </div>

      <section class:here={tab === 'design'} class="design">
        <h2>Design</h2>
        <div class="strip" bind:clientWidth={width} style="height: {size.height}px">
          <canvas bind:this={stripCanvas} class:wait={!strip} aria-hidden="true" style="height: {size.height}px"></canvas>
          <!-- svelte-ignore a11y_interactive_supports_focus -->
          <div class="row" role="radiogroup" aria-label="Design" bind:this={row} on:scroll={scrolled} on:keydown={key} style="padding-inline: calc(50% - {size.pitch / 2}px)">
            {#each looks as look, i}
              <button type="button" role="radio" aria-checked={i === chosen} aria-label={nameOf(look)} tabindex={i === chosen ? 0 : -1} style="width: {size.pitch}px" on:click={() => pick(i)}>
                {#if !strip}<span style="background: {plainColours(look)}"></span>{/if}
              </button>
            {/each}
          </div>
        </div>
        <p class="label" aria-live="polite">{label.name} <span lang="ar" dir="rtl">{label.ar}</span></p>
      </section>

      <section class:here={tab === 'colours'}>
        <h2>Colours</h2>
        <div class="line">
          {#each recipe.colours as c, i}
            <label class="swatch" style="background: {c}">
              <span class="hide">Colour {i + 1} of 4</span>
              {#if here}<input type="color" value={c} on:input={(e) => colour(i, e.currentTarget.value)} />{/if}
            </label>
          {/each}
          <button type="button" class="pill" disabled={recipe.style === 'wing' || recipe.style === 'plain'} on:click={() => change({ seed: Math.floor(Math.random() * 1000) })}>Mix again</button>
        </div>
        <div class="pills" role="group" aria-label="Pattern">
          {#each PATTERNS as p}
            <button type="button" class="pill" class:on={recipe.style === p.style} aria-pressed={recipe.style === p.style} on:click={() => change({ style: p.style })}>{p.name}</button>
          {/each}
        </div>
      </section>

      {#if !fixedName}
        <section class:here={tab === 'name'}>
          <h2><label for="cm-name">Name on the card</label></h2>
          <input
            id="cm-name"
            class="text"
            type="text"
            dir="auto"
            maxlength={NAME_MAX}
            placeholder={emptyName}
            autocomplete="name"
            autocapitalize="words"
            spellcheck="false"
            enterkeyhint="done"
            value={recipe.name}
            on:input={(e) => {
              const name = cleanName(e.currentTarget.value);
              if (name !== e.currentTarget.value) e.currentTarget.value = name;
              change({ name });
            }}
            on:keydown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          />
          <p class="hint">In Latin or Arabic letters, up to {NAME_MAX}.</p>
        </section>
      {/if}

      <section class:here={tab === 'finish'}>
        <h2>Finish</h2>
        <div class="pills" role="group" aria-label="Finish">
          {#each FINISHES as f}
            <button type="button" class="pill" class:on={recipe.finish === f} aria-pressed={recipe.finish === f} on:click={() => { kept.finish = true; change({ finish: f }, true); }}>{finishNames[f]}</button>
          {/each}
        </div>
      </section>

      {#if stickers.length}
        <section class:here={tab === 'sticker'}>
          <h2>Sticker</h2>
          <div class="stickers" role="group" aria-label="Sticker">
            <button type="button" class:on={!recipe.sticker} aria-pressed={!recipe.sticker} on:click={() => change({ sticker: '' })}>None</button>
            {#each stickers as s}
              <button type="button" class:on={recipe.sticker === s.name} aria-pressed={recipe.sticker === s.name} aria-label={s.label} title={s.label} on:click={() => change({ sticker: s.name })}>
                <img src={assets.sticker(s.name)} alt="" width="48" height="48" loading="lazy" />
              </button>
            {/each}
          </div>
        </section>
      {/if}

      <section class:here={tab === 'place'}>
        <h2>Background</h2>
        <div class="pills" role="group" aria-label="Background">
          {#each BACKDROPS as b}
            <button type="button" class="pill" class:on={recipe.backdrop === b} aria-pressed={recipe.backdrop === b} disabled={flat} on:click={() => { kept.backdrop = true; change({ backdrop: b }); }}>{placeNames[b]}</button>
          {/each}
        </div>
      </section>
    </div>
  </div>
</div>

<style>
  .cm {
    container-type: inline-size;
  }

  .all {
    display: flex;
    flex-direction: column;
  }

  /* On a phone everything stands in one column, and saving takes the place of the other choices. */
  .left,
  .right {
    display: contents;
  }

  .tabs {
    order: 1;
  }

  section {
    order: 2;
  }

  /* On a phone the card stays in sight while someone changes it. */
  .stage {
    position: sticky;
    top: var(--cm-top, 0px);
    z-index: 2;
    height: min(80vw, 27rem);
    height: min(80cqw, 42svh, 27rem);
    margin-inline: calc(var(--cm-gutter, 0px) * -1);
    overflow: hidden;
    background: var(--ad-fill);
  }

  .stage canvas,
  .stage img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .stage canvas:not(.flat) {
    cursor: grab;
    touch-action: pan-y;
    opacity: 0;
    transition: opacity 0.35s ease;
    -webkit-user-select: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
  }

  .stage.ready canvas {
    opacity: 1;
  }

  .stage.held canvas:not(.flat) {
    cursor: grabbing;
  }

  .stage .flat {
    inset: 50% auto auto 50%;
    width: min(78%, 26rem);
    height: auto;
    aspect-ratio: 1.586;
    border-radius: 4.2% / 6.7%;
    transform: translate(-50%, -50%);
    box-shadow: 0 16px 40px rgba(16, 18, 24, 0.18);
  }

  .tools {
    display: flex;
    gap: 0.375rem;
    padding: 0.875rem 0 0.25rem;
  }

  button,
  input {
    font: inherit;
  }

  .tool,
  .pill,
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.375rem;
    border: 0;
    background: var(--ad-fill);
    color: var(--ad-ink);
    font-family: var(--ad-heading-font);
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }

  .tool {
    min-height: 2.5rem;
    padding: 0 0.75rem 0 0.5625rem;
    border-radius: 12px;
    font-size: 0.875rem;
  }

  .tool svg {
    width: 1.125rem;
    height: 1.125rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.9;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .main,
  .pill.on {
    background: var(--ad-ink);
    color: #ffffff;
  }

  @media (hover: hover) {
    .tool:hover:not(:disabled),
    .pill:hover:not(:disabled),
    .btn:hover:not(:disabled) {
      background: var(--ad-fill-hover);
    }

    .main.main:hover:not(:disabled),
    .pill.on.on:hover:not(:disabled) {
      background: #2a2e35;
    }
  }

  .tool.main {
    margin-left: auto;
  }

  :disabled {
    cursor: default;
    opacity: 0.45;
  }

  :focus-visible {
    outline: 2px solid var(--ad-ink);
    outline-offset: 2px;
  }

  .tabs {
    position: relative;
    display: flex;
    gap: 0.5rem;
    margin-inline: calc(var(--cm-gutter, 0px) * -1);
    padding: 0.75rem var(--cm-gutter, 0px);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .tabs::-webkit-scrollbar,
  .row::-webkit-scrollbar,
  .stickers::-webkit-scrollbar {
    display: none;
  }

  .pill {
    flex: none;
    min-height: 2.25rem;
    padding: 0.375rem 0.875rem;
    border-radius: 999px;
    font-size: 0.875rem;
  }

  section {
    display: none;
    min-height: 9.5rem;
    padding-top: 0.375rem;
  }

  section.here {
    display: block;
  }

  h2 {
    margin: 0 0 0.625rem;
    font-family: var(--ad-heading-font);
    font-size: 0.9375rem;
    font-weight: 600;
    letter-spacing: 0;
    color: var(--ad-ink);
  }

  section > h2 {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .strip {
    position: relative;
    margin-inline: calc(var(--cm-gutter, 0px) * -1);
  }

  .strip canvas {
    position: absolute;
    inset: 0;
    width: 100%;
  }

  /* An unpainted one is black. */
  .wait {
    visibility: hidden;
  }

  .row {
    position: relative;
    display: flex;
    height: 100%;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
  }

  .row button {
    flex: none;
    display: grid;
    place-items: center;
    height: 100%;
    padding: 0;
    border: 0;
    border-radius: 14px;
    background: none;
    cursor: pointer;
    scroll-snap-align: center;
    -webkit-tap-highlight-color: transparent;
  }

  /* The chosen design stands in the middle from the first moment, before the page has its script. */
  .row button[aria-checked='true'] {
    scroll-initial-target: nearest;
  }

  .row button:focus-visible {
    outline-offset: -4px;
  }

  .row button span {
    width: 88%;
    aspect-ratio: 1.586;
    border-radius: 12px;
  }

  .label {
    margin: 0.5rem 0 0;
    text-align: center;
    font-family: var(--ad-heading-font);
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .label span {
    margin-left: 0.375rem;
    font-weight: 400;
    color: var(--ad-muted);
  }

  .line,
  .pills,
  .saves {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .line + .pills {
    margin-top: 0.875rem;
  }

  .swatch {
    position: relative;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px rgba(18, 20, 23, 0.12);
    cursor: pointer;
  }

  .swatch:focus-within {
    outline: 2px solid var(--ad-ink);
    outline-offset: 2px;
  }

  .swatch input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    cursor: pointer;
  }

  .hide {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .text {
    width: 100%;
    max-width: 26rem;
    padding: 0.75rem 0.875rem;
    border: 1px solid transparent;
    border-radius: 12px;
    background: var(--ad-fill);
    font-size: 1rem;
    color: var(--ad-text);
  }

  .text:focus {
    outline: none;
    border-color: #cfd1d6;
    background: #ffffff;
    box-shadow: 0 0 0 4px rgba(18, 20, 23, 0.06);
  }

  .hint {
    margin: 0.5rem 0 0;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .stickers {
    display: grid;
    grid-template-rows: repeat(2, 4rem);
    grid-auto-flow: column;
    grid-auto-columns: 4rem;
    gap: 0.5rem;
    margin-inline: calc(var(--cm-gutter, 0px) * -1);
    padding: 2px var(--cm-gutter, 0px);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .stickers button {
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 14px;
    background: var(--ad-fill);
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--ad-ink);
    cursor: pointer;
  }

  .stickers button.on {
    background: #ffffff;
    box-shadow: inset 0 0 0 2px var(--ad-ink);
  }

  .btn {
    min-height: 2.875rem;
    padding: 0.625rem 1.125rem;
    border-radius: 12px;
    font-size: 0.9375rem;
  }

  .said {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    min-height: 1.25rem;
    margin: 0.75rem 0 0;
    font-size: 0.875rem;
    color: var(--ad-text);
    overflow-wrap: anywhere;
  }

  .said svg {
    flex: none;
    width: 1.125rem;
    height: 1.125rem;
    fill: var(--ad-success);
  }

  .said path {
    fill: none;
    stroke: #ffffff;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .failed {
    color: var(--ad-error);
  }

  /* Wider than a phone nothing goes from edge to edge. */
  @media (min-width: 641px) {
    .stage {
      border-radius: 18px;
    }
  }

  /* The smallest phones: the words say enough. */
  @media (max-width: 350px) {
    .tool {
      padding: 0 0.75rem;
    }

    .tool svg {
      display: none;
    }
  }

  /* Wide: the card on the left, everything that can be changed on the right. */
  @container (min-width: 820px) {
    .all {
      display: grid;
      grid-template-columns: minmax(0, 1.42fr) minmax(20rem, 1fr);
      gap: 2.5rem;
      align-items: start;
    }

    .left,
    .right {
      display: block;
    }

    .left {
      position: sticky;
      top: calc(var(--cm-top, 0px) + 1rem);
    }

    .stage {
      position: relative;
      top: 0;
      height: auto;
      aspect-ratio: 4 / 3.15;
      margin-inline: 0;
    }

    .tabs {
      display: none;
    }

    section,
    section.here {
      display: block;
      min-height: 0;
      padding: 0;
    }

    section + section,
    section.save {
      margin-top: 1.5rem;
    }

    section > h2 {
      position: static;
      width: auto;
      height: auto;
      clip-path: none;
    }

    .strip,
    .stickers {
      margin-inline: 0;
    }

    .stickers {
      grid-template-rows: none;
      grid-auto-flow: row;
      grid-template-columns: repeat(auto-fill, minmax(3.25rem, 1fr));
      grid-auto-rows: 3.25rem;
      padding: 0;
      overflow: visible;
    }

    .stickers img {
      width: 2.375rem;
      height: 2.375rem;
    }

    .tool.main {
      display: none;
    }
  }
</style>
