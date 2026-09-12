<script lang="ts">
  import { onMount } from 'svelte';
  import Header from '$components/navigation/Header.svelte';
  import MobileNav from '$components/navigation/MobileNav.svelte';
  import AudioPlayer from '$components/media/AudioPlayer.svelte';
  import { themeStore } from '$lib/stores/theme';
  import {
    registerAudioElement,
    onTimeUpdate,
    onEnded,
    onLoadedMetadata,
    onProgress,
    onError
  } from '$lib/stores/player';
  import '../app.css';

  export let data;

  let audioRef: HTMLAudioElement;

  onMount(() => {
    if (typeof window !== 'undefined') {
      (window as any).__W1_API_URL__ = data.apiUrl;
    }
    themeStore.init();
    if (audioRef) {
      registerAudioElement(audioRef);
    }
  });
</script>

<a href="#main-content" class="skip-link">Skip to main content</a>

<div class="app-shell">
  <Header user={data.user} unreadCount={data.unreadCount} />

  <main id="main-content" class="app-content">
    <slot />
  </main>

  <!-- Persistent Global Audio Player -->
  <AudioPlayer />

  <!-- Mobile Bottom Navigation -->
  <MobileNav user={data.user} />

  <!-- Underlying Persistent HTML5 Audio Element -->
  <audio
    bind:this={audioRef}
    on:timeupdate={onTimeUpdate}
    on:ended={onEnded}
    on:loadedmetadata={onLoadedMetadata}
    on:progress={onProgress}
    on:error={onError}
    preload="metadata"
  ></audio>
</div>

<style>
  .app-shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    position: relative;
    padding-top: var(--header-height);
    /* Ensure padding at bottom for docked audio player and mobile navigation */
    padding-bottom: calc(var(--player-height) + 4.5rem);
  }

  .app-content {
    flex: 1 0 auto;
    width: 100%;
  }

  @media (min-width: 900px) {
    .app-shell {
      padding-bottom: calc(var(--player-height) + 1rem);
    }
  }
</style>
