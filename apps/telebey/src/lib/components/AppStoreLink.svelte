<script lang="ts">
  import { t } from '$lib/i18n';
  /** The app's App Store page, or empty while it isn't published. */
  export let url = '';
</script>

{#if url}
  <a class="btn btn--ink" href={url} target="_blank" rel="noopener noreferrer">{$t('Download on the App Store')}</a>
{:else}
  <p class="soon">{$t('Coming soon to the App Store')}</p>
{/if}

<style>
  .soon { width: fit-content; padding: 0.6rem 1rem; border-radius: var(--r-s); background: #fff; color: var(--ink); font-weight: 700; }
</style>
