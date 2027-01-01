<script lang="ts">
  import { page } from '$app/stores';
  import { l, t } from '$lib/i18n';

  /** The company behind Telebey, as filled in under Admin > Go live. Until then only the way to reach support. */
  $: c = ($page.data.company ?? {}) as Record<string, string>;
</script>

{#if c.name}
  <address>
    <strong>{c.name}</strong>
    {#if c.address}<span>{c.address}</span>{/if}
    {#if c.registration}<span>{$t('Company number')} <bdi>{c.registration}</bdi></span>{/if}
    {#if c.tax}<span>{$t('Tax number')} <bdi>{c.tax}</bdi></span>{/if}
    {#if c.email}<a class="link" href="mailto:{c.email}">{c.email}</a>{/if}
    {#if c.phone}<a class="link" href="tel:{c.phone.replace(/[^\d+]/g, '')}"><bdi>{c.phone}</bdi></a>{/if}
  </address>
{/if}
<p><a class="link" href={$l('/mail')}>{$t('Message support')}</a></p>

<style>
  address { display: grid; justify-items: start; gap: 0.15rem; margin-bottom: 0.75rem; font-style: normal; }
</style>
