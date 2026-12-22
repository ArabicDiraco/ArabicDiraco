<script lang="ts">
  import '../app.css';
  import { onNavigate } from '$app/navigation';
  import { page } from '$app/stores';
  import { setTexts, stripLang } from '$lib/i18n';
  import { styleVars } from '$lib/homeStyle';
  import Header from '$lib/components/Header.svelte';
  import Footer from '$lib/components/Footer.svelte';
  import type { LayoutData } from './$types';

  export let data: LayoutData;

  onNavigate((navigation) => {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (navigation.from?.url.pathname === navigation.to?.url.pathname) return;
    return new Promise((resolve) => {
      document.startViewTransition(async () => {
        resolve();
        await navigation.complete;
      });
    });
  });

  // Before any text is shown; the server does the same in its hooks.
  $: setTexts(data.settings.texts);

  $: path = stripLang($page.url.pathname).replace(/^\/$/, '');
</script>

<svelte:head>
  {#if !$page.error}
    <link rel="canonical" href="{data.siteOrigin}{$page.url.pathname}" />
    <link rel="alternate" hreflang="en" href="{data.siteOrigin}/en{path}" />
    <link rel="alternate" hreflang="ar" href="{data.siteOrigin}/ar{path}" />
    <link rel="alternate" hreflang="x-default" href="{data.siteOrigin}{path || '/'}" />
  {/if}
</svelte:head>

<div class="hn-shell" style={styleVars(data.settings.style, data.settings.colors)}>
  <Header member={data.member} settings={data.settings} />

  <main class="hn-main">
    <slot />
  </main>

  <Footer navigation={data.navigation} site={data.site} diracoUrl={data.diracoUrl} />
</div>

<style>
  .hn-shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .hn-main {
    flex: 1;
  }
</style>
