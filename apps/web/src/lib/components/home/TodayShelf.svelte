<script lang="ts">
  import CoverArt from '$components/audio/CoverArt.svelte';
  import { coverTitle } from '$lib/listen';
  import type { TodayPick } from '$lib/server/today';

  /** Something to read, hear and watch, another one every day. */
  export let picks: TodayPick[];
  /** On its own page there is nothing more to see. */
  export let more = true;
</script>

{#if picks.length}
  <section class="au-section" aria-labelledby="today-h">
    <div class="au-section-head">
      <h2 class="au-section-title" id="today-h">For today</h2>
      {#if more}<a class="au-see-all" href="/discover">More for today</a>{/if}
    </div>
    <ul style="--n: {picks.length}">
      {#each picks as p (p.href)}
        <li>
          <a href={p.href}>
            <CoverArt title={coverTitle(p.title)} image={p.image} tone={p.tone} size={440} />
            <span class="what">{p.what}</span>
            <strong dir="auto">{p.title}</strong>
            {#if p.by}<span class="by" dir="auto">{p.by}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    gap: 1.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: grid;
    justify-items: start;
    color: inherit;
    text-decoration: none;
  }

  a > :global(.cover) {
    width: 100%;
  }

  .what {
    margin-top: 0.875rem;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  strong {
    display: -webkit-box;
    max-width: 100%;
    margin-top: 0.125rem;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    font-family: var(--ad-heading-font);
    font-size: 1.0625rem;
    font-weight: 700;
    line-height: 1.3;
    text-align: left;
    color: var(--ad-ink);
  }

  a:hover strong {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .by {
    max-width: 100%;
    margin-top: 0.125rem;
    overflow: hidden;
    font-size: 0.875rem;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ad-muted);
  }

  @media (max-width: 760px) {
    ul {
      grid-template-columns: none;
      grid-auto-flow: column;
      grid-auto-columns: 9.5rem;
      gap: 1rem;
      margin: 0 calc(-1 * var(--gutter));
      padding: 0 var(--gutter) 0.5rem;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      scroll-padding-inline: var(--gutter);
      scrollbar-width: none;
    }

    li {
      scroll-snap-align: start;
    }
  }
</style>
