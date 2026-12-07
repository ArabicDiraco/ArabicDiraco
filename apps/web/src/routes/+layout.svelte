<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import UtilityBar from '$components/navigation/UtilityBar.svelte';
  import Header from '$components/navigation/Header.svelte';
  import MobileNav from '$components/navigation/MobileNav.svelte';
  import Footer from '$components/navigation/Footer.svelte';
  import AudioPlayer from '$components/media/AudioPlayer.svelte';
  import { themeStore } from '$lib/stores/theme';
  import { createContentHub } from '$lib/services/signalr';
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
      (window as any).__ARABICDIRACO_API_URL__ = data.apiUrl;
    }
    themeStore.init();
    if (audioRef) {
      registerAudioElement(audioRef);
    }

    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const hub = createContentHub(() => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        invalidateAll();
      }, 300);
    });

    return () => {
      clearTimeout(refreshTimer);
      hub?.disconnect();
    };
  });
</script>

<a href="#main-content" class="skip-link">Skip to main content</a>

<div class="app-shell">
  <UtilityBar />
  <Header user={data.user} unreadCount={data.unreadCount} />

  <main id="main-content" class="app-content">
    <slot />
  </main>

  <Footer />

  <MobileNav user={data.user} />

  <!-- Persistent Global Audio Player -->
  <AudioPlayer />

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
    background: #ffffff;
    padding-bottom: calc(var(--player-height) + var(--bottom-nav-height) + env(safe-area-inset-bottom, 0px) + 1rem);
  }

  .app-content {
    flex: 1 0 auto;
    width: 100%;
    background: #ffffff;
  }
</style>
