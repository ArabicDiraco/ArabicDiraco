<script lang="ts">
  import { page } from '$app/stores';
  import { lang, t } from '$lib/i18n/stores';

  /** What search engines, WhatsApp and other apps show about a page. */
  export let title: string;
  export let description = '';
  /** A picture on this site or elsewhere; without one the HomeNet picture is used. */
  export let image = '';
  export let type: 'website' | 'article' | 'profile' = 'website';
  /** Keep this page out of search engines. */
  export let hidden = false;
  /** Facts for search engines, in the words of schema.org. */
  export let facts: Record<string, unknown> | null = null;

  const short = (text: string, max: number) => {
    const line = text.replace(/\s+/g, ' ').trim();
    return line.length <= max ? line : `${line.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
  };

  $: origin = String($page.data.siteOrigin ?? '');
  $: about = short(description, 200);
  // Other apps cannot show drawings (SVG).
  $: own = image && !/\.svg(\?|$)/i.test(image) ? image : '';
  $: picture = own.startsWith('/') ? origin + own : own || `${origin}/social-share.png`;
  $: data = facts && JSON.stringify({ '@context': 'https://schema.org', ...facts }).replace(/</g, '\\u003c');
</script>

<svelte:head>
  <title>{title}</title>
  {#if about}<meta name="description" content={about} />{/if}
  {#if hidden}<meta name="robots" content="noindex" />{/if}
  <meta property="og:site_name" content={$t('HomeNet')} />
  <meta property="og:type" content={type} />
  <meta property="og:title" content={title} />
  {#if about}<meta property="og:description" content={about} />{/if}
  <meta property="og:url" content="{origin}{$page.url.pathname}" />
  <meta property="og:image" content={picture} />
  <meta property="og:locale" content={$lang === 'ar' ? 'ar_AE' : 'en_AE'} />
  <meta name="twitter:card" content="summary_large_image" />
  {#if data}{@html `<script type="application/ld+json">${data}</` + 'script>'}{/if}
</svelte:head>
