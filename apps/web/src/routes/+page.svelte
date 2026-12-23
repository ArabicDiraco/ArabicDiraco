<script lang="ts">
  import { page } from '$app/stores';
  import SeoHead from '$components/common/SeoHead.svelte';
  import NewsFront from '$components/news/NewsFront.svelte';

  export let data;
</script>

<SeoHead
  title="Arabic Diraco: news, radio, markets and homes"
  description="News, podcasts, live radio, books, markets, online banking and homes from Arabic Diraco."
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

<NewsFront
  title={data.selectedTag ? `#${data.selectedTag}` : 'News'}
  basePath="/"
  leadWithCover={true}
  articles={data.articles}
  featured={data.featured}
  breaking={data.breaking}
  totalCount={data.totalCount}
  currentPage={data.currentPage}
  pageSize={data.pageSize}
  query={data.query}
/>
