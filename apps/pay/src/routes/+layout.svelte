<script lang="ts">
  import '../app.css';
  import Header from '$lib/components/Header.svelte';
  import Footer from '$lib/components/Footer.svelte';
  import TestNotice from '$lib/components/TestNotice.svelte';
  import type { LayoutData } from './$types';

  export let data: LayoutData;
</script>

<div class="shell">
  {#if data.testMode}<TestNotice />{/if}
  <Header user={data.user} accountUrl={data.accountUrl} />
  <main>
    <slot />
  </main>
  <Footer />
</div>

<style>
  .shell {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }

  main {
    flex: 1;
  }
</style>
