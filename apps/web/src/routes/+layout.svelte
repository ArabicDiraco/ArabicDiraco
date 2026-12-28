<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate, invalidate, invalidateAll } from '$app/navigation';
  import { page } from '$app/stores';
  import Header from '$components/navigation/Header.svelte';
  import Footer from '$components/navigation/Footer.svelte';
  import MobileNav from '$components/navigation/MobileNav.svelte';
  import AudioPlayer from '$components/media/AudioPlayer.svelte';
  import { setApiUrl } from '$lib/api';
  import { followProfile } from '$lib/stores/deviceProfile';
  import { followSaves } from '$lib/stores/deviceSaves';
  import { playerStore } from '$lib/stores/player';
  import '../app.css';

  export let data;

  let scrollY = 0;
  $: scrolled = scrollY > 4;

  // Sign-in screens get the narrow 640px layout with only a lock in the navbar.
  const secureRoutes = ['/auth', '/app-login'];
  // the chat has its own message bar at the bottom, so no floating dock there
  $: inChat = $page.url.pathname === '/messages' || $page.url.pathname.startsWith('/messages/');
  // Reading a book and making a card need the whole screen: the bar at the top scrolls away, and nothing floats over the page.
  $: wholeScreen = ['/books/[slug]/read/[chapter]', '/Banking/card'].includes($page.route.id ?? '');
  $: secure = data.canLogIn && secureRoutes.some((r) => $page.url.pathname === r || $page.url.pathname.startsWith(`${r}/`));

  // The first page of each section has the soft sky of the iPhone app. Stories and HomeNet, which has its own colours, don't.
  const skyRoutes = new Set([
    '/', '/news', '/news/category/[category]', '/overview', '/discover', '/markets', '/markets/stocks', '/markets/crypto', '/markets/currencies', '/markets/watchlist',
    '/radio', '/podcasts', '/audio', '/tv/[[channel]]', '/books', '/playlists', '/creators', '/meetings', '/stickers', '/search', '/saved', '/profile',
    '/settings', '/notifications', '/invest', '/invest/account', '/app', '/Banking', '/support'
  ]);
  $: hasSky = skyRoutes.has($page.route.id ?? '');

  // On a phone a row of choices goes on beyond the edge. The one that is chosen has to be in sight.
  afterNavigate(() => {
    for (const chip of document.querySelectorAll('.ad-chips .ad-chip.active')) {
      const row = chip.closest('.ad-chips') as Element;
      const [a, b] = [chip.getBoundingClientRect(), row.getBoundingClientRect()];
      row.scrollLeft += a.left + a.width / 2 - (b.left + b.width / 2);
    }
  });

  // Before the page itself starts: it may ask the API as soon as it is there.
  setApiUrl(data.apiUrl);

  onMount(() => {
    const unfollow = [followSaves(), followProfile()];

    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let hub: { disconnect: () => void } | null = null;
    let gone = false;
    // The live connection is a large script, and only an API of our own has news to send over it.
    if (data.apiUrl) {
      import('$lib/services/signalr')
        .then(({ createContentHub }) => {
          if (gone) return;
          hub = createContentHub(() => {
            clearTimeout(refreshTimer);
            refreshTimer = setTimeout(() => {
              invalidateAll();
            }, 300);
          });
        })
        .catch(() => undefined);
    }

    // new chat messages light up the chat icon without a page reload
    const chatTimer = setInterval(() => {
      if (data.user && document.visibilityState === 'visible') invalidate('chat:unread');
    }, 30000);

    return () => {
      gone = true;
      clearInterval(chatTimer);
      clearTimeout(refreshTimer);
      unfollow.forEach((stop) => stop());
      hub?.disconnect();
    };
  });
</script>

<svelte:window bind:scrollY />

<svelte:head>
  <!-- What a phone shows behind the clock: the same as the top edge of the page (--sky-top in app.css). -->
  <meta name="theme-color" content={hasSky && !scrolled ? '#eeecf9' : '#ffffff'} />
</svelte:head>

<a href="#main-content" class="skip-link">Skip to main content</a>

<div class="app-shell" class:has-sky={hasSky} class:is-scrolled={scrolled} class:has-player={!!$playerStore.currentTrack} class:whole-screen={wholeScreen}>
  <Header user={data.user} canLogIn={data.canLogIn} unreadCount={data.unreadCount} chatUnread={data.chatUnread} {secure} navigation={data.navigation} />

  <main id="main-content" class="app-content">
    {#if !secure && !inChat}
      <div class="frame page-frame">
        <slot />
      </div>
    {:else}
      <slot />
    {/if}
  </main>

  {#if !inChat}
    <Footer narrow={secure} navigation={data.navigation} canLogIn={data.canLogIn} />
  {/if}

  <!-- Floating bottom navigation (not on the sign-in screens) -->
  {#if !secure && !inChat && !wholeScreen}
    <MobileNav user={data.user} canLogIn={data.canLogIn} />
  {/if}

  <!-- Plays on while someone goes to another page -->
  <AudioPlayer />
</div>

<style>
  .app-shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    position: relative;
    background: #ffffff;
  }

  .app-shell.has-player {
    padding-bottom: calc(var(--player-height) + env(safe-area-inset-bottom, 0px));
  }

  /* The bar of the book, or the card someone makes, stays at the top instead. */
  .app-shell.whole-screen :global(.ad-topbar) {
    position: static;
  }

  .app-content {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    width: 100%;
    background: #ffffff;
  }

  .page-frame {
    flex: 1 0 auto;
  }
</style>
