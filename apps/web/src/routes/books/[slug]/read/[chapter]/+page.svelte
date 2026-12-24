<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate, beforeNavigate } from '$app/navigation';
  import SeoHead from '$components/common/SeoHead.svelte';
  import { getApiUrl, getBrowserClient } from '$lib/api';
  import { bookAuthor, chapterName, chapterNumber, type SiteBook, type SiteChapter } from '$lib/books';
  import { doneInBook, keepPlace, placeIn } from '$lib/stores/reading';

  export let data;

  $: book = data.book as SiteBook;
  $: chapter = data.currentChapter as SiteChapter;
  $: chapters = data.chapters as SiteChapter[];
  $: previous = data.prevChapter as SiteChapter | null;
  $: next = data.nextChapter as SiteChapter | null;
  $: slug = book.slug || book.id;
  $: at = chapters.findIndex((c) => c.id === chapter.id);
  $: number = chapterNumber(chapter);

  const SIZES = ['sm', 'md', 'lg'] as const;
  const THEMES = [
    { id: 'default', name: 'White paper' },
    { id: 'sepia', name: 'Warm paper' },
    { id: 'dark', name: 'Dark paper' }
  ] as const;
  let size: (typeof SIZES)[number] = 'md';
  let theme: (typeof THEMES)[number]['id'] = 'default';
  let listOpen = false;
  let list: HTMLElement | undefined;

  /** How far down the chapter, from 0 to 1. */
  let place = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function setting(name: string): string | null {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  }

  function keepSetting(name: string, value: string) {
    try {
      localStorage.setItem(name, value);
    } catch {
      // It lasts until the page is closed.
    }
  }

  const room = () => document.documentElement.scrollHeight - window.innerHeight;

  function moved() {
    place = room() > 0 ? Math.min(1, Math.max(0, window.scrollY / room())) : 1;
    clearTimeout(timer);
    timer = setTimeout(remember, 600);
  }

  function remember() {
    clearTimeout(timer);
    timer = undefined;
    const done = doneInBook(chapters, chapter.id, place);
    keepPlace({ slug, title: book.title, author: bookAuthor(book), chapter: chapter.id, chapterName: chapterName(chapter), place, done });
    // Members keep it in their account too, when this website has its own API.
    if (data.user && getApiUrl() && !book.free) {
      const [id, at] = [book.id, { chapterNumber: chapter.chapterNumber, percentage: done }];
      getBrowserClient()
        .then((api) => api.updateReadingProgress(id, at))
        .catch(() => undefined);
    }
  }

  onMount(() => {
    const keptSize = setting('arabicdiraco_reader_size');
    if (SIZES.some((s) => s === keptSize)) size = keptSize as typeof size;
    const keptTheme = setting('arabicdiraco_reader_theme');
    if (THEMES.some((t) => t.id === keptTheme)) theme = keptTheme as typeof theme;
    const leaving = () => timer && remember();
    window.addEventListener('pagehide', leaving);
    return () => {
      window.removeEventListener('pagehide', leaving);
      clearTimeout(timer);
    };
  });

  beforeNavigate(() => {
    if (timer) remember();
  });

  afterNavigate(({ type }) => {
    listOpen = false;
    const kept = placeIn(slug);
    // Back to the line where someone stopped, unless they had finished the chapter or go to a note.
    if (type !== 'popstate' && !location.hash && kept?.chapter === chapter.id && kept.place > 0.01 && kept.place < 0.98) {
      requestAnimationFrame(() => window.scrollTo({ top: kept.place * room(), behavior: 'instant' }));
    }
    moved();
  });

  function outside(e: MouseEvent) {
    if (listOpen && list && !list.contains(e.target as Node)) listOpen = false;
  }
</script>

<svelte:window on:scroll|passive={moved} on:click={outside} on:keydown={(e) => e.key === 'Escape' && (listOpen = false)} />

<SeoHead title="{chapterName(chapter)} — {book.title} | Arabic Diraco" description="{chapterName(chapter)}, from {book.title} by {bookAuthor(book)}." noIndex={true} />

<div class="reader" data-paper={theme}>
  <div class="line" aria-hidden="true"><span style="transform: scaleX({place})"></span></div>

  <div class="tools">
    <div class="tools-in">
      <a class="back" href="/books/{slug}"><span aria-hidden="true">←</span> <span class="title">{book.title}</span></a>

      <div class="right">
        <div class="chapters" bind:this={list}>
          <button type="button" class="tool" aria-expanded={listOpen} aria-controls="chapter-list" on:click={() => (listOpen = !listOpen)}>Chapters</button>
          <ol id="chapter-list" hidden={!listOpen}>
            {#each chapters as c (c.id)}
              {@const n = chapterNumber(c)}
              <li><a href="/books/{slug}/read/{c.id}" aria-current={c.id === chapter.id ? 'page' : undefined}>{n === null ? '' : `${n}. `}{c.title}</a></li>
            {/each}
          </ol>
        </div>

        <div class="group" role="group" aria-label="Size of the letters">
          {#each SIZES as s, i}
            <button type="button" class="tool letter-{s}" aria-pressed={size === s} aria-label={['Small letters', 'Normal letters', 'Large letters'][i]} on:click={() => { size = s; keepSetting('arabicdiraco_reader_size', s); }}>A</button>
          {/each}
        </div>

        <div class="group" role="group" aria-label="Paper">
          {#each THEMES as t}
            <button type="button" class="tool paper" data-paper={t.id} aria-pressed={theme === t.id} aria-label={t.name} on:click={() => { theme = t.id; keepSetting('arabicdiraco_reader_theme', t.id); }}><span></span></button>
          {/each}
        </div>
      </div>
    </div>
  </div>

  <article class="size-{size}">
    <header>
      <p>{number === null ? `${at + 1} of ${chapters.length}` : `Chapter ${number}`}{chapter.part ? ` · ${chapter.part}` : ''}</p>
      <h1>{chapter.title}</h1>
      {#if chapter.estimatedReadMinutes}<p>{chapter.estimatedReadMinutes} min</p>{/if}
    </header>

    <div class="text" lang={book.language ?? undefined}>
      {#if chapter.contentHtml}
        {@html chapter.contentHtml}
      {:else if chapter.contentMarkdown || chapter.content}
        <div class="plain">{chapter.contentMarkdown || chapter.content}</div>
      {:else}
        <p>The text of this chapter is not on the website yet.</p>
      {/if}
    </div>

    <nav aria-label="Chapters before and after">
      {#if previous}
        <a href="/books/{slug}/read/{previous.id}" rel="prev"><span>Previous</span>{previous.title}</a>
      {/if}
      {#if next}
        <a class="next" href="/books/{slug}/read/{next.id}" rel="next"><span>Next</span>{next.title}</a>
      {:else}
        <a class="next" href="/books"><span>That was the last page</span>Find another book</a>
      {/if}
    </nav>
  </article>
</div>

<style>
  .reader {
    --paper: #ffffff;
    --letters: var(--ad-text);
    --faint: var(--ad-muted);
    --control: var(--ad-fill);
    --rule: var(--ad-line);
    min-height: 100vh;
    background: var(--paper);
    /* The paper runs to both edges of the screen, also beside the page */
    box-shadow: 0 0 0 100vmax var(--paper);
    clip-path: inset(0 -100vmax);
    color: var(--letters);
  }

  .reader[data-paper='sepia'] {
    --paper: #f8f1e3;
    --letters: #433422;
    --faint: #78664d;
    --control: #efe5d0;
    --rule: #e3d7bf;
  }

  .reader[data-paper='dark'] {
    --paper: #15171b;
    --letters: #dfe1e5;
    --faint: #9a9fa8;
    --control: #24272d;
    --rule: #2c3037;
  }

  .line {
    position: fixed;
    inset: 0 0 auto;
    z-index: 1000;
    height: 3px;
    pointer-events: none;
  }

  .line span {
    display: block;
    height: 100%;
    background: var(--ad-palm);
    transform-origin: 0 0;
  }

  .tools {
    position: sticky;
    top: 0;
    z-index: 40;
    background: var(--paper);
    border-bottom: 1px solid var(--rule);
  }

  .tools-in {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.25rem 1rem;
    max-width: 60rem;
    margin: 0 auto;
    padding: 0.5rem var(--gutter);
  }

  .back {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
    min-height: 2.5rem;
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--letters);
    text-decoration: none;
  }

  .back .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .right {
    display: flex;
    align-items: center;
    gap: 0.625rem;
  }

  .group {
    display: flex;
    border-radius: 999px;
    background: var(--control);
  }

  .tool {
    display: grid;
    place-items: center;
    min-width: 2.5rem;
    height: 2.5rem;
    padding: 0 0.5rem;
    border: 0;
    border-radius: 999px;
    background: none;
    font: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--letters);
    cursor: pointer;
  }

  .chapters .tool {
    padding: 0 1rem;
    background: var(--control);
  }

  .tool[aria-pressed='true'],
  .tool[aria-expanded='true'] {
    background: var(--letters);
    color: var(--paper);
  }

  .letter-sm {
    font-size: 0.75rem;
  }

  .letter-lg {
    font-size: 1.125rem;
  }

  .paper span {
    width: 1.125rem;
    height: 1.125rem;
    border: 1px solid var(--ad-input-line);
    border-radius: 50%;
    background: #ffffff;
  }

  .paper[data-paper='sepia'] span {
    background: #f3e4c4;
  }

  .paper[data-paper='dark'] span {
    background: #15171b;
  }

  .chapters {
    position: relative;
  }

  .chapters ol {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    z-index: 2;
    width: min(22rem, calc(100vw - 2.5rem));
    max-height: min(26rem, 60vh);
    margin: 0;
    padding: 0.5rem;
    overflow-y: auto;
    border-radius: var(--radius-lg);
    background: #ffffff;
    box-shadow: var(--shadow-lg);
    list-style: none;
  }

  .chapters li a {
    display: block;
    padding: 0.625rem 0.75rem;
    border-radius: var(--radius-md);
    font-size: 0.9375rem;
    line-height: 1.4;
    color: var(--ad-text);
    text-decoration: none;
  }

  .chapters li a:hover,
  .chapters li a[aria-current] {
    background: var(--ad-fill);
  }

  .chapters li a[aria-current] {
    font-weight: 600;
  }

  article {
    max-width: 44rem;
    margin: 0 auto;
    padding: 3rem var(--gutter) 5rem;
  }

  header {
    margin-bottom: 2.75rem;
    text-align: center;
  }

  header p {
    margin: 0;
    font-size: 0.875rem;
    color: var(--faint);
  }

  h1 {
    margin: 0.5rem 0;
    font-size: clamp(1.625rem, 4.5vw, 2.25rem);
    line-height: 1.2;
    color: inherit;
    text-wrap: balance;
  }

  .text {
    font-family: Georgia, 'Times New Roman', serif;
    overflow-wrap: break-word;
  }

  .size-sm .text {
    font-size: 1rem;
    line-height: 1.65;
  }

  .size-md .text {
    font-size: 1.1875rem;
    line-height: 1.7;
  }

  .size-lg .text {
    font-size: 1.4375rem;
    line-height: 1.65;
  }

  .plain {
    white-space: pre-line;
  }

  .text :global(p) {
    margin: 0 0 1.1em;
  }

  .text :global(h3),
  .text :global(h4) {
    margin: 2em 0 0.75em;
    font-size: 1.05em;
    color: inherit;
    text-align: center;
  }

  .text > :global(h3:first-child) {
    margin-top: 0;
  }

  /* All verses start on one line, a little to the right */
  .text :global(.verse) {
    max-width: 26em;
    margin-inline: auto;
  }

  .text :global(blockquote) {
    margin: 1.4em 0;
    padding: 0 1.25em;
  }

  .text :global(cite) {
    display: block;
    color: var(--faint);
  }

  .text :global(p cite),
  .text :global(li cite) {
    display: inline;
    color: inherit;
  }

  .text :global(hr) {
    width: 4rem;
    margin: 2em auto;
    border: 0;
    border-top: 1px solid var(--faint);
  }

  .text :global(sup) {
    font-size: 0.65em;
    line-height: 0;
  }

  .text :global(a) {
    color: inherit;
    text-decoration: underline;
    text-decoration-color: var(--faint);
    text-underline-offset: 3px;
  }

  .text :global(sup a) {
    padding: 0.75em 0.3em;
    font-family: var(--font-sans);
    text-decoration: none;
    color: var(--faint);
  }

  .text :global(table) {
    display: block;
    width: max-content;
    max-width: 100%;
    margin: 1.4em auto;
    overflow-x: auto;
    border-collapse: collapse;
    font-size: 0.85em;
  }

  .text :global(td),
  .text :global(th) {
    padding: 0.35em 0.75em;
    border-bottom: 1px solid var(--rule);
    text-align: left;
    vertical-align: top;
  }

  .text :global(.notes) {
    padding-left: 1.75em;
    border-top: 0;
    font-size: 0.85em;
    line-height: 1.6;
  }

  .text :global(.notes li) {
    margin-bottom: 0.75em;
    scroll-margin-top: 9rem;
  }

  .text :global(.notes p) {
    display: inline;
  }

  .text :global(sup a[id]) {
    scroll-margin-top: 9rem;
  }

  nav {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
    margin-top: 3.5rem;
  }

  nav a {
    display: block;
    padding: 0.875rem 1.125rem;
    border-radius: var(--radius-lg);
    background: var(--control);
    font-weight: 600;
    line-height: 1.35;
    color: var(--letters);
    text-decoration: none;
  }

  nav a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  nav a span {
    display: block;
    margin-bottom: 0.25rem;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--faint);
  }

  nav .next {
    grid-column: 2;
    text-align: right;
  }

  @media (max-width: 640px) {
    .right {
      width: 100%;
      justify-content: space-between;
      gap: 0.375rem;
    }

    .tool {
      min-width: 2.25rem;
    }

    .back {
      width: 100%;
      min-height: 2rem;
    }

    .chapters ol {
      right: auto;
      left: 0;
    }

    article {
      padding-top: 2rem;
    }
  }

  @media (max-width: 370px) {
    .tool {
      min-width: 1.875rem;
      padding: 0 0.25rem;
    }

    .chapters .tool {
      padding: 0 0.75rem;
    }
  }
</style>
