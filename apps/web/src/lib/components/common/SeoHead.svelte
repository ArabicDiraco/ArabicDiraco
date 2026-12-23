<script lang="ts">
  import { page } from '$app/stores';

  export let title: string = 'Global Media Platform';
  export let description: string = 'News, podcasts, live radio, books, markets, online banking and homes from Arabic Diraco.';
  /** Only for a page that is also somewhere else; otherwise it is the page's own address. */
  export let canonicalUrl: string | undefined = undefined;
  export let ogImage: string = '/og-default.jpg';
  export let ogType: string = 'website';
  export let jsonLd: Record<string, unknown> | null = null;
  export let schema: Record<string, unknown> | null = null;
  export let image: string | undefined = undefined;
  export let type: string | undefined = undefined;
  export let noIndex: boolean = false;
  export let publishedTime: string | undefined = undefined;
  export let modifiedTime: string | undefined = undefined;
  export let author: string | undefined = undefined;
  export let section: string | undefined = undefined;
  export let tags: string[] | undefined = undefined;

  function pageTitle(value: string): string {
    return value
      .replace(/\s*[|—–-]\s*Arabic Diraco(?:\s.*)?$/i, '')
      .replace(/^Arabic Diraco(?:\.com)?\s*[|—–-]\s*/i, '')
      .trim();
  }

  $: resolvedPageTitle = pageTitle(title);
  $: fullTitle = resolvedPageTitle ? `Arabic Diraco | ${resolvedPageTitle}` : 'Arabic Diraco';
  $: origin = $page.data.siteOrigin || $page.url.origin;
  $: canonical = canonicalUrl || `${origin}${$page.url.pathname}`;
  // Other websites and apps need the full address of the picture.
  $: resolvedImage = new URL(image || ogImage, origin).href;
  $: resolvedType = type || ogType;
  $: resolvedSchema = schema || jsonLd;
</script>

<svelte:head>
  <title>{fullTitle}</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={canonical} />

  {#if noIndex}
    <meta name="robots" content="noindex, nofollow" />
  {/if}

  <!-- Open Graph / Facebook -->
  <meta property="og:type" content={resolvedType} />
  <meta property="og:url" content={canonical} />
  <meta property="og:title" content={fullTitle} />
  <meta property="og:description" content={description} />
  <meta property="og:image" content={resolvedImage} />
  <meta property="og:site_name" content="Arabic Diraco" />

  {#if publishedTime}
    <meta property="article:published_time" content={publishedTime} />
  {/if}
  {#if modifiedTime}
    <meta property="article:modified_time" content={modifiedTime} />
  {/if}
  {#if author}
    <meta property="article:author" content={author} />
  {/if}
  {#if section}
    <meta property="article:section" content={section} />
  {/if}
  {#if tags && tags.length > 0}
    {#each tags as t}
      <meta property="article:tag" content={t} />
    {/each}
  {/if}

  <!-- Twitter -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:url" content={canonical} />
  <meta name="twitter:title" content={fullTitle} />
  <meta name="twitter:description" content={description} />
  <meta name="twitter:image" content={resolvedImage} />

  <!-- JSON-LD Structured Data -->
  {#if resolvedSchema}
    {@html `<script type="application/ld+json">${JSON.stringify(resolvedSchema).replace(/</g, '\\u003c')}<\/script>`}
  {/if}
</svelte:head>
