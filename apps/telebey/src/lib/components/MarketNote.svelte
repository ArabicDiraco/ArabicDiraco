<script lang="ts">
  import { page } from '$app/stores';
  import { l, lang, t } from '$lib/i18n';
  import { regionName } from '$lib/region';

  /** Says before somebody fills a cart that ordering isn't open where they are. */
  $: market = $page.data.market as { country: string; open: boolean } | undefined;
</script>

{#if market && !market.open}
  <p class="note">
    <strong>{$t('You can’t order from {country} yet.', { country: regionName(market.country, $lang) })}</strong>
    <a class="link" href={$l('/waitlist')}>{$t('Tell me when I can')}</a>
  </p>
{/if}

<style>
  .note { display: flex; flex-wrap: wrap; gap: 0.25rem 0.75rem; margin: 0 0 1.5rem; padding: 0.9rem 1.1rem; border-radius: var(--r-m); background: var(--yellow); color: var(--ink); }
  .note .link { color: var(--ink); }
</style>
