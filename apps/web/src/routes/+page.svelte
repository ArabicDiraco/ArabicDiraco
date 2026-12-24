<script lang="ts">
  import { page } from '$app/stores';
  import SeoHead from '$components/common/SeoHead.svelte';
  import NewsFront from '$components/news/NewsFront.svelte';
  import TodayShelf from '$components/home/TodayShelf.svelte';

  export let data;
</script>

<SeoHead
  title="Arabic Diraco: news, radio, markets and homes"
  description="News, live radio, TV, podcasts, books, prices of coins, currencies and gold, and homes in Dubai. In one place and free."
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
  heading="Arabic Diraco: news, radio, markets and homes"
  articles={data.articles}
  featured={data.featured}
  breaking={data.breaking}
  totalCount={data.totalCount}
  currentPage={data.currentPage}
  pageSize={data.pageSize}
  query={data.query}
>
  <TodayShelf slot="today" picks={data.picks} />
</NewsFront>
