<script lang="ts">
  import '../app.css';
  import Header from '$lib/components/Header.svelte';
  import Footer from '$lib/components/Footer.svelte';
  import type { LayoutData } from './$types';

  export let data: LayoutData;
</script>

<div class="cc-shell">
  <Header site={data.site} globals={data.globals} user={data.user} />
  <main class="cc-main">
    <slot />
  </main>
  <Footer site={data.site} globals={data.globals} diracoUrl={data.diracoUrl} />
</div>

<style>
  .cc-shell {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }

  .cc-main {
    flex: 1;
  }
</style>
