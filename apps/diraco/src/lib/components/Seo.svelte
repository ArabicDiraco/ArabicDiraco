<script lang="ts">
  import { page } from '$app/stores';
  import type { Site } from '@w1/sdk';

  export let site: Site;
  export let title: string | null | undefined = null;
  export let description: string | null | undefined = null;
  export let image: string | null | undefined = null;
  export let type = 'website';

  $: fullTitle = title ? (title.includes(site.name) ? title : `${title} | ${site.name}`) : site.defaultSeoTitle || site.name;
  $: desc = description || site.defaultSeoDescription || site.tagline || '';
  $: base = ($page.data.siteUrl as string) || $page.url.origin;
  $: canonical = `${base}${$page.url.pathname === '/' ? '' : $page.url.pathname}` || base;
  $: ogImage = image || site.defaultOgImageUrl || `${base}/brand/diraco-globe-640.png`;
</script>

<svelte:head>
  <title>{fullTitle}</title>
  {#if desc}<meta name="description" content={desc} />{/if}
  <link rel="canonical" href={canonical} />
  <meta property="og:site_name" content={site.name} />
  <meta property="og:type" content={type} />
  <meta property="og:title" content={fullTitle} />
  {#if desc}<meta property="og:description" content={desc} />{/if}
  <meta property="og:url" content={canonical} />
  <meta property="og:image" content={ogImage} />
  <meta name="twitter:card" content="summary_large_image" />
</svelte:head>
