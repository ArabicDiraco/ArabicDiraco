<script lang="ts">
  import AppScreen from '$lib/components/AppScreen.svelte';
  import { SCREENS, type ScreenName } from '$lib/appScreens';

  /** A framed box with a real app screen, cropped at the bottom, and an optional label floating over it. */
  export let screen: ScreenName;
  export let alt: string;
  export let label = '';
  export let eager = false;
</script>

<div class="app-shot">
  <div class="phone">
    <AppScreen src="/app/{screen}.webp" {alt} width={SCREENS[screen].width} height={SCREENS[screen].height} {eager} />
  </div>
  {#if label}<div class="float-card"><span class="dot"></span>{label}</div>{/if}
</div>

<style>
  .app-shot {
    position: relative;
    display: grid;
    place-items: end center;
    height: 34rem;
    padding-top: 2.5rem;
    border-radius: var(--radius-xl);
    background: #ffffff;
    border: 1px solid var(--ad-border);
    overflow: hidden;
  }

  .phone {
    width: 18.5rem;
    height: 100%;
    padding: 0 0.5rem;
    overflow: hidden;
  }

  .float-card {
    position: absolute;
    left: 50%;
    bottom: 2.5rem;
    transform: translateX(-50%);
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 1.125rem;
    border-radius: 999px;
    background: #ffffff;
    border: 1px solid var(--ad-border);
    box-shadow: 0 10px 30px rgba(16, 24, 40, 0.08);
    font-size: 0.9375rem;
    font-weight: 500;
    color: var(--ad-ink);
    white-space: nowrap;
  }

  .dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: #1f9d55;
  }

  @media (max-width: 640px) {
    .app-shot {
      height: 26rem;
      padding-top: 2rem;
    }

    .phone {
      width: 15rem;
    }

    .float-card {
      bottom: 1.5rem;
      font-size: 0.875rem;
    }
  }
</style>
