<script lang="ts">
  import { page } from '$app/stores';
  import SeoHead from '$components/common/SeoHead.svelte';
  import Directory from '$components/home/Directory.svelte';
</script>

<SeoHead
  title="All sections — Arabic Diraco"
  description="Every part of Arabic Diraco on one page: news, podcasts, radio, TV, books, markets, banking, HomeNet and meetings."
  schema={{
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    'name': 'Arabic Diraco',
    'url': $page.data.siteOrigin,
    'potentialAction': {
      '@type': 'SearchAction',
      'target': `${$page.data.siteOrigin}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string'
    }
  }}
/>

<Directory />
