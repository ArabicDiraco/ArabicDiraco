<script lang="ts">
  import '../app.css';
  import Header from '$lib/components/Header.svelte';
  import Footer from '$lib/components/Footer.svelte';
  import type { LayoutData } from './$types';

  export let data: LayoutData;
</script>

<div class="tb-shell">
  <Header site={data.site} user={data.user} />
  <main class="tb-main">
    <slot />
  </main>
  <Footer navigation={data.navigation} site={data.site} diracoUrl={data.diracoUrl} />
</div>

<style>
  .tb-shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .tb-main {
    flex: 1;
  }
</style>
