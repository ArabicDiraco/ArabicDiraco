<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import { installer } from './app';

  /** How Cloud gets its own icon on a home screen. A phone shows its own way, other screens show both. */
  let phone: 'iphone' | 'android' | '' = '';
  onMount(() => {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)) phone = 'iphone';
    else if (ua.includes('Android')) phone = 'android';
  });

  async function install() {
    await $installer?.prompt();
    // It can be asked only once.
    installer.set(null);
  }
</script>

{#if phone && $installer}
  <button type="button" class="btn" on:click={install}>{$t('Put it there')}</button>
{:else}
  <div class="ways">
    {#if phone !== 'android'}
      <section><h3>iPhone</h3><ol><li>{$t('Open this page in Safari.')}</li><li>{$t('Tap the Share button.')}</li><li>{$t('Choose “Add to Home Screen”.')}</li></ol></section>
    {/if}
    {#if phone !== 'iphone'}
      <section><h3>Android</h3><ol><li>{$t('Open this page in Chrome.')}</li><li>{$t('Tap the three dots at the top.')}</li><li>{$t('Choose “Add to Home screen”.')}</li></ol></section>
    {/if}
  </div>
{/if}

<style>
  .ways { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 1rem; text-align: start; }
  section { padding: 1.1rem 1.25rem 1.25rem; border-radius: 22px; background: #fff; }
  h3 { font-family: var(--font-sans); font-size: 1.05rem; font-weight: 700; color: var(--ink); }
  ol { display: grid; gap: 0.35rem; margin: 0.5rem 0 0; padding-inline-start: 1.25rem; line-height: 1.4; }
</style>
