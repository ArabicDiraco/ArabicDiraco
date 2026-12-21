<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import PostCard from './PostCard.svelte';
  import type { BlogPost } from '$lib/server/blog';

  /** Blog posts from the admin panel; when there are none, the built-in guides show. */
  export let posts: BlogPost[] = [];

  /**
   * "New to Diraco Pay?" heading with a sliding row of guide cards. Slides on its own every few
   * seconds (paused on hover, focus, the pause button, or when the visitor prefers less motion);
   * dots, arrows and swipe/scroll move it by hand.
   */
  type Art = 'steps' | 'invoice' | 'part' | 'currency' | 'receipts' | 'app';
  const guides: { title: string; text: string; href: string; art: Art; dark: boolean }[] = [
    { title: 'Paying an invoice in three steps', text: 'Enter the invoice number and amount, check everything on one page, then confirm. You get a receipt with its own number straight away.', href: '/pay', art: 'steps', dark: true },
    { title: 'Where do I find my invoice number?', text: 'At the top of every DIRACO invoice, next to the date. It usually starts with INV-, and a link from the invoice fills it in for you.', href: '/help#q1', art: 'invoice', dark: false },
    { title: 'Can I pay part of an invoice?', text: 'Yes. Enter the amount you pay now and mention it in the note, so the DIRACO team can match every part to the same invoice.', href: '/help#q4', art: 'part', dark: true },
    { title: 'Euro, dirham or dollar', text: 'Pay in EUR, AED or USD. Use the currency shown on your invoice, so the amount matches exactly what DIRACO expects.', href: '/help#q2', art: 'currency', dark: false },
    { title: 'Your receipts, always at hand', text: 'Every payment is listed under My payments. Search by invoice or receipt number, open a receipt and print it.', href: '/payments', art: 'receipts', dark: true },
    { title: 'Diraco Pay on your home screen', text: 'Install Diraco Pay like an app: one tap to open, full screen, no app store needed. It works on iPhone and Android.', href: '/app', art: 'app', dark: false }
  ];

  const INTERVAL = 6000;
  let track: HTMLDivElement;
  let current = 0;
  let paused = false;
  let hovering = false;
  let reduceMotion = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  /** How many cards fit side by side, so the dots count "pages", not cards. */
  let perView = 3;
  $: count = posts.length || guides.length;
  $: pages = Math.max(1, count - perView + 1);

  function cardWidth(): number {
    const card = track?.querySelector<HTMLElement>('.slide');
    if (!card) return 1;
    const gap = parseFloat(getComputedStyle(track).columnGap || '0');
    return card.offsetWidth + gap;
  }

  function measure() {
    if (!track) return;
    perView = Math.max(1, Math.round(track.clientWidth / cardWidth()));
    onScroll();
  }

  function goTo(i: number) {
    current = (i + pages) % pages;
    track?.scrollTo({ left: current * cardWidth(), behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  function onScroll() {
    if (!track) return;
    current = Math.min(pages - 1, Math.round(track.scrollLeft / cardWidth()));
  }

  $: running = !paused && !hovering && !reduceMotion;
  $: {
    clearInterval(timer);
    if (running) timer = setInterval(() => goTo(current + 1), INTERVAL);
  }

  onMount(() => {
    reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    paused = reduceMotion;
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  });

  onDestroy(() => clearInterval(timer));
</script>

<section class="guides" aria-roledescription="carousel" aria-label="Guides">
  <div class="guides-head">
    <h2>New to Diraco Pay? Learn the basics</h2>
    <div class="guides-intro">
      <p>Short guides on paying an invoice, part payments, currencies, receipts and the app, for first-time payers and regular ones.</p>
      <a href={posts.length ? '/blog' : '/help'} class="btn btn--big">Read more</a>
    </div>
  </div>

  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <div
    class="track"
    bind:this={track}
    on:scroll={onScroll}
    on:mouseenter={() => (hovering = true)}
    on:mouseleave={() => (hovering = false)}
    on:focusin={() => (hovering = true)}
    on:focusout={() => (hovering = false)}
  >
    {#each posts as post, i (post.slug)}
      <div class="slide" aria-roledescription="slide" aria-label="{i + 1} of {posts.length}">
        <PostCard {post} dark={i % 2 === 0} />
      </div>
    {:else}
    {#each guides as g, i}
      <a href={g.href} class="guide slide" aria-roledescription="slide" aria-label="{i + 1} of {guides.length}: {g.title}">
        <div class="art" class:dark={g.dark} aria-hidden="true">
          <span class="ring r1"></span><span class="ring r2"></span>
          {#if g.art === 'steps'}
            <div class="steps-art"><span>1</span><i></i><span>2</span><i></i><span class="on">✓</span></div>
          {:else if g.art === 'invoice'}
            <div class="paper"><b>INVOICE</b><em>INV-2026-0142</em><i></i><i></i><i class="short"></i></div>
          {:else if g.art === 'part'}
            <div class="split"><span class="half a"></span><span class="half b"></span><b>50%</b></div>
          {:else if g.art === 'currency'}
            <div class="coins"><span>€</span><span>AED</span><span>$</span></div>
          {:else if g.art === 'receipts'}
            <div class="stack"><span></span><span></span><span class="top"><b>DP-7D2E</b><em>€ 1,250.00</em></span></div>
          {:else}
            <div class="home"><span></span><span></span><span class="app"><img src="/icon-180.png" alt="" /></span><span></span><span></span><span></span></div>
          {/if}
        </div>
        <h3>{g.title}</h3>
        <p>{g.text}</p>
      </a>
    {/each}
    {/each}
  </div>

  <div class="controls">
    <div class="left">
      <div class="dots" role="group" aria-label="Choose guides">
        {#each Array(pages) as _, i}
          <button type="button" class="dot" class:active={i === current} aria-label="Go to guides {i + 1}" aria-current={i === current ? 'true' : undefined} on:click={() => goTo(i)}></button>
        {/each}
      </div>
      <button type="button" class="round" on:click={() => (paused = !paused)} aria-label={paused ? 'Play the slides' : 'Pause the slides'}>
        {#if paused}
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
        {:else}
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6.5" y="5" width="3.5" height="14" rx="1" /><rect x="14" y="5" width="3.5" height="14" rx="1" /></svg>
        {/if}
      </button>
    </div>
    <div class="arrows">
      <button type="button" class="round" on:click={() => goTo(current - 1)} aria-label="Previous guides">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
      </button>
      <button type="button" class="round" on:click={() => goTo(current + 1)} aria-label="Next guides">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6" /></svg>
      </button>
    </div>
  </div>
</section>

<style>
  .guides {
    padding: 4.5rem var(--gutter) 3rem;
    background: var(--ad-band);
    border-bottom: 1px dashed var(--ad-line);
  }

  .guides-head {
    display: grid;
    grid-template-columns: 1.15fr 1fr;
    gap: 3rem;
    align-items: start;
    margin-bottom: 3rem;
  }

  h2 {
    margin: 0;
    font-size: clamp(2rem, 4vw, 3.25rem);
    line-height: 1.05;
    letter-spacing: -0.03em;
  }

  .guides-intro p {
    margin: 0 0 1.75rem;
    font-size: 1.0625rem;
    color: var(--ad-muted);
  }

  .btn--big {
    min-height: 3.25rem;
    padding: 0.875rem 1.75rem;
    font-size: 1.0625rem;
  }

  .track {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: calc((100% - 2 * 1.5rem) / 3);
    column-gap: 1.5rem;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    overscroll-behavior-x: contain;
  }

  .track::-webkit-scrollbar {
    display: none;
  }

  .slide {
    scroll-snap-align: start;
  }

  .guide {
    color: inherit;
    text-decoration: none;
  }

  .guide h3 {
    margin: 1.5rem 0 0.75rem;
    font-size: 1.375rem;
    line-height: 1.2;
  }

  .guide p {
    margin: 0;
    color: var(--ad-muted);
    font-size: 0.9375rem;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .guide:hover h3 {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .guide:focus-visible {
    outline: none;
  }

  .guide:focus-visible .art {
    outline: 2px solid var(--ad-ink); outline-offset: 2px;
  }

  /* ---------- Artwork (house colours only) ---------- */
  .art {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 2.4 / 1;
    border-radius: var(--radius-xl);
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    color: var(--ad-ink);
    overflow: hidden;
    transition: border-color 0.2s ease;
  }

  .guide:hover .art {
    border-color: var(--ad-border-strong);
  }

  .art.dark {
    background: var(--ad-ink);
    border-color: var(--ad-ink);
    color: #ffffff;
  }

  .ring {
    position: absolute;
    border-radius: 50%;
    border: 1px dashed currentColor;
    opacity: 0.18;
  }

  .r1 { width: 70%; aspect-ratio: 1; }
  .r2 { width: 45%; aspect-ratio: 1; }

  .steps-art {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .steps-art span {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 50%;
    border: 1.5px solid currentColor;
    font-family: var(--ad-heading-font);
    font-weight: 600;
  }

  .steps-art span.on {
    background: #ffffff;
    color: var(--ad-ink);
  }

  .steps-art i {
    width: 1.75rem;
    border-top: 1.5px dashed currentColor;
    opacity: 0.5;
  }

  .paper {
    position: relative;
    display: grid;
    gap: 0.375rem;
    width: 9rem;
    padding: 0.875rem;
    border-radius: var(--radius-md);
    background: #ffffff;
    border: 1px solid var(--ad-border);
    transform: rotate(-4deg);
  }

  .paper b {
    font-size: 0.625rem;
    letter-spacing: 0.08em;
    color: var(--ad-muted);
  }

  .paper em {
    font-style: normal;
    font-family: var(--ad-heading-font);
    font-weight: 600;
    font-size: 0.8125rem;
    padding: 0.125rem 0.375rem;
    border-radius: var(--radius-sm);
    background: var(--ad-fill);
    justify-self: start;
  }

  .paper i {
    height: 0.375rem;
    border-radius: 999px;
    background: var(--ad-fill);
  }

  .paper i.short {
    width: 60%;
  }

  .split {
    position: relative;
    display: grid;
    place-items: center;
    width: 6rem;
    height: 6rem;
  }

  .half {
    position: absolute;
    inset: 0;
    border-radius: 50%;
  }

  .half.a {
    background: conic-gradient(#ffffff 0 50%, transparent 50% 100%);
  }

  .half.b {
    border: 1.5px dashed #ffffff;
  }

  .split b {
    position: relative;
    margin-left: -3rem;
    font-family: var(--ad-heading-font);
    color: var(--ad-ink);
  }

  .coins {
    position: relative;
    display: flex;
  }

  .coins span {
    display: grid;
    place-items: center;
    width: 4rem;
    height: 4rem;
    margin-left: -0.75rem;
    border-radius: 50%;
    background: #ffffff;
    border: 1.5px solid var(--ad-ink);
    font-family: var(--ad-heading-font);
    font-weight: 800;
    font-size: 1.125rem;
  }

  .coins span:nth-child(2) {
    background: var(--ad-ink);
    color: #ffffff;
    font-size: 0.875rem;
    transform: translateY(-0.5rem);
  }

  .stack {
    position: relative;
    width: 10rem;
    height: 5.5rem;
  }

  .stack span {
    position: absolute;
    inset: 0;
    border-radius: var(--radius-md);
    background: rgba(255, 255, 255, 0.18);
  }

  .stack span:nth-child(1) { transform: translate(1rem, -1rem); }
  .stack span:nth-child(2) { transform: translate(0.5rem, -0.5rem); background: rgba(255, 255, 255, 0.35); }

  .stack .top {
    display: grid;
    align-content: center;
    padding: 0 1rem;
    background: #ffffff;
    color: var(--ad-ink);
  }

  .stack .top b {
    font-size: 0.75rem;
    color: var(--ad-muted);
  }

  .stack .top em {
    font-style: normal;
    font-family: var(--ad-heading-font);
    font-weight: 600;
    font-size: 1.125rem;
  }

  .home {
    position: relative;
    display: grid;
    grid-template-columns: repeat(3, 2.5rem);
    gap: 0.75rem;
  }

  .home span {
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 0.75rem;
    background: var(--ad-fill);
  }

  .home .app {
    overflow: hidden;
    border: 1px solid var(--ad-border);
    transform: scale(1.2);
  }

  .home .app img {
    width: 100%;
    height: 100%;
  }

  /* ---------- Controls ---------- */
  .controls {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 2.5rem;
  }

  .left,
  .arrows {
    display: flex;
    gap: 0.75rem;
  }

  .dots {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    height: 3rem;
    padding: 0 1.25rem;
    border-radius: 999px;
    background: var(--ad-fill-hover);
  }

  .dot {
    width: 0.5rem;
    height: 0.5rem;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: #b9bcc3;
    cursor: pointer;
    transition: width 0.2s ease, background 0.2s ease;
  }

  .dot.active {
    width: 2.25rem;
    background: var(--ad-ink);
  }

  .round {
    display: grid;
    place-items: center;
    width: 3rem;
    height: 3rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--ad-fill-hover);
    color: var(--ad-ink);
    cursor: pointer;
  }

  .round:hover {
    background: #dfe0e5;
  }

  .round:focus-visible,
  .dot:focus-visible {
    outline: 2px solid var(--ad-ink);
    outline-offset: 2px;
  }

  @media (max-width: 900px) {
    .guides-head {
      grid-template-columns: 1fr;
      gap: 1.25rem;
    }

    .track {
      grid-auto-columns: 75%;
    }
  }

  @media (max-width: 640px) {
    .guides {
      padding-top: 3rem;
    }

    .guides-intro .btn {
      width: 100%;
    }

    /* cards run to the screen edge, first card on the 20px line */
    .track {
      grid-auto-columns: 84%;
      column-gap: 1rem;
      margin-inline: calc(-1 * var(--gutter));
      padding-inline: var(--gutter);
      scroll-padding-inline: var(--gutter);
    }

    .guide h3 {
      font-size: 1.1875rem;
    }

    .arrows {
      display: none;
    }
  }
</style>
