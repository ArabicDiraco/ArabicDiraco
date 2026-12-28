<script lang="ts">
  import { onMount } from 'svelte';
  import BookCover from './BookCover.svelte';
  import { readingNow, stopReading, type Reading } from '$lib/stores/reading';

  /** The books someone is reading in this browser. Nothing when there is nothing. */
  export let most = 6;

  let reading: Reading[] = [];
  onMount(() => (reading = readingNow()));

  function remove(slug: string) {
    stopReading(slug);
    reading = readingNow();
  }
</script>

{#if reading.length}
  <section aria-labelledby="reading-h">
    <h2 class="au-section-title" id="reading-h">Continue reading</h2>
    <ul>
      {#each reading.slice(0, most) as r (r.slug)}
        <li>
          <a href="/books/{r.slug}/read/{r.chapter}">
            <span class="small"><BookCover title={r.title} author={r.author} /></span>
            <span class="where">
              <strong>{r.title}</strong>
              <span>{r.chapterName}</span>
              <span class="bar" aria-hidden="true"><span style="width: {r.done}%"></span></span>
              <span>{r.done}% read</span>
            </span>
          </a>
          <button type="button" on:click={() => remove(r.slug)} aria-label="Remove {r.title} from this list">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
    gap: 1rem;
    margin: 1rem 0 2.25rem;
    padding: 0;
    list-style: none;
  }

  li {
    position: relative;
    border: 1px solid var(--ad-card-line);
    border-radius: 16px;
    background: #ffffff;
    box-shadow: var(--shadow-md);
  }

  li:hover {
    box-shadow: var(--shadow-lg);
  }

  a {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.875rem 3rem 0.875rem 0.875rem;
    color: inherit;
    text-decoration: none;
  }

  .small {
    flex: none;
    width: 3.75rem;
  }

  .where {
    display: grid;
    flex: 1;
    gap: 0.25rem;
    min-width: 0;
    font-size: 0.8125rem;
    line-height: 1.35;
    color: var(--ad-muted);
  }

  .where strong {
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .bar {
    height: 4px;
    margin-top: 0.25rem;
    border-radius: 999px;
    background: var(--ad-fill-hover);
    overflow: hidden;
  }

  .bar span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--ad-ink);
  }

  button {
    position: absolute;
    top: 0.25rem;
    right: 0.25rem;
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ad-muted);
    cursor: pointer;
  }

  button:hover {
    color: var(--ad-ink);
  }

  svg {
    width: 1.125rem;
    height: 1.125rem;
  }
</style>
