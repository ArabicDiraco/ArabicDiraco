<script lang="ts">
  import AppScreen from '$lib/components/AppScreen.svelte';
  import { SCREENS, type ScreenName } from '$lib/appScreens';

  /**
   * A row of real app screens with a caption under each. Desktop: a grid of four. Phones: one row
   * that scrolls sideways, running to the screen edges.
   */
  export let title: string;
  export let text = '';
  export let items: { screen: ScreenName; label: string; text: string }[];
</script>

<section class="row-section">
  <div class="how-head">
    <h2>{title}</h2>
    {#if text}<p>{text}</p>{/if}
  </div>
  <ul class="row">
    {#each items as item}
      <li>
        <div class="shot">
          <AppScreen src="/app/{item.screen}.webp" alt="" width={SCREENS[item.screen].width} height={SCREENS[item.screen].height} />
        </div>
        <h3>{item.label}</h3>
        <p>{item.text}</p>
      </li>
    {/each}
  </ul>
</section>

<style>
  .row-section {
    border-bottom: 1px dashed var(--ad-line);
  }

  .row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 2rem 1.5rem;
    margin: 0;
    padding: 2.5rem var(--gutter) 3.5rem;
    list-style: none;
  }

  .shot {
    height: 22rem;
    padding: 1.5rem 1.5rem 0;
    border-radius: var(--radius-lg);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line);
    overflow: hidden;
  }

  h3 {
    margin: 1rem 0 0.25rem;
    font-size: 1.0625rem;
  }

  p {
    margin: 0;
    font-size: 0.9375rem;
    color: var(--ad-muted);
  }

  @media (max-width: 900px) {
    .row {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  /* phones: one sideways-scrolling row to the screen edges */
  @media (max-width: 640px) {
    .row {
      display: flex;
      gap: 1rem;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      scrollbar-width: none;
      padding-bottom: 2.5rem;
    }

    .row::-webkit-scrollbar {
      display: none;
    }

    .row li {
      flex: 0 0 72%;
      scroll-snap-align: start;
      scroll-margin-left: var(--gutter);
    }

    .shot {
      height: 20rem;
    }
  }
</style>
