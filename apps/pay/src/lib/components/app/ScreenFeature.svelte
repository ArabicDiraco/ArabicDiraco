<script lang="ts">
  import AppScreen from '$lib/components/AppScreen.svelte';
  import { SCREENS, type ScreenName } from '$lib/appScreens';

  /** Picture-and-text section: a real app screen on a grey panel beside a heading, text and points. */
  export let screen: ScreenName;
  export let kicker = '';
  export let title: string;
  export let text: string;
  export let points: string[] = [];
  export let href = '';
  export let linkLabel = '';
  export let reverse = false;
</script>

<section class="feature" class:reverse>
  <div class="art" aria-hidden="true">
    <div class="phone">
      <AppScreen src="/app/{screen}.webp" alt="" width={SCREENS[screen].width} height={SCREENS[screen].height} />
    </div>
  </div>
  <div class="text">
    {#if kicker}<p class="kicker">{kicker}</p>{/if}
    <h2>{title}</h2>
    <p class="body">{text}</p>
    {#if points.length}
      <ul class="checks">
        {#each points as point}<li>{point}</li>{/each}
      </ul>
    {/if}
    {#if href}<a {href} class="btn btn--secondary more">{linkLabel} <span aria-hidden="true">›</span></a>{/if}
  </div>
</section>

<style>
  .feature {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4rem;
    align-items: center;
    padding: 4.5rem var(--gutter);
    border-bottom: 1px dashed var(--ad-line);
  }

  .reverse .art {
    order: 2;
  }

  .art {
    display: flex;
    justify-content: center;
    height: 27rem;
    padding-top: 2.5rem;
    border-radius: var(--radius-xl);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line);
    overflow: hidden;
  }

  .phone {
    width: 16.5rem;
    padding: 0 0.5rem;
  }

  h2 {
    margin: 0;
    font-size: clamp(1.875rem, 3.4vw, 2.5rem);
    line-height: 1.08;
    letter-spacing: -0.03em;
  }

  .body {
    margin: 1rem 0 0;
    max-width: 30rem;
    font-size: 1.0625rem;
    color: var(--ad-muted);
  }

  .checks {
    margin-top: 1.5rem;
  }

  .more {
    margin-top: 2rem;
  }

  @media (max-width: 900px) {
    .feature {
      grid-template-columns: 1fr;
      gap: 2rem;
      padding: 3rem var(--gutter);
    }

    .reverse .art {
      order: 0;
    }

    .art {
      height: 22rem;
      padding-top: 2rem;
    }

    .phone {
      width: 14rem;
    }
  }
</style>
